//! Which credentials there are: name, project, when the value was last changed and when to
//! change it next (FR-13, FR-119). All of it is ordinary, readable data; the values are in the
//! vault under the same id. A project's environment variables (FR-118) are its credentials whose
//! name can be a variable's name.

use std::collections::HashSet;

use chrono::{Days, NaiveDate};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};

use super::envfile::is_name;
use super::{clean_project, has_hidden};
use crate::clock::{start_of_day_ms, Clock};
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::events::Event;
use crate::ids::new_id;
use crate::reminders;

pub const NAME_MAX: usize = 100;
/// The pet reminds this many days before the date, and the list calls it due from then on.
pub const REMIND_DAYS: u64 = 7;
/// Per project; the vault's file has a limit of its own.
pub const NAMES_MAX: usize = 300;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Credential {
    pub id: String,
    /// "" = no project.
    pub project: String,
    pub name: String,
    /// The vault has a value for it.
    pub stored: bool,
    /// Its name can be a variable in the project's `.env`.
    pub in_env: bool,
    #[cfg_attr(feature = "ts", ts(type = "number | null"))]
    pub changed_at: Option<i64>,
    /// `YYYY-MM-DD`.
    pub rotate_by: Option<String>,
    /// The date is within a week, or has passed.
    pub due: bool,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export, optional_fields = nullable))]
#[serde(default)]
pub struct CredentialInput {
    /// Missing: a new one.
    pub id: Option<String>,
    pub project: String,
    pub name: String,
    pub rotate_by: Option<String>,
}

struct Saved {
    id: String,
    project: String,
    name: String,
    changed_at: Option<i64>,
    rotate_by: Option<String>,
    reminder_id: Option<String>,
}
const COLUMNS: &str = "id, project, name, changed_at, rotate_by, reminder_id";
fn from_row(r: &Row) -> rusqlite::Result<Saved> {
    Ok(Saved {
        id: r.get(0)?,
        project: r.get(1)?,
        name: r.get(2)?,
        changed_at: r.get(3)?,
        rotate_by: r.get(4)?,
        reminder_id: r.get(5)?,
    })
}
fn load(conn: &Connection, id: &str) -> Result<Saved> {
    conn.query_row(
        &format!("SELECT {COLUMNS} FROM credentials WHERE id = ?1"),
        [id],
        from_row,
    )
    .optional()?
    .ok_or_else(|| AppError::not_found("That credential no longer exists."))
}

fn parse_day(day: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(day, "%Y-%m-%d")
        .ok()
        .filter(|d| d.format("%Y-%m-%d").to_string() == day)
}

fn is_due(day: &str, today: NaiveDate) -> bool {
    parse_day(day).is_some_and(|d| d <= today + Days::new(REMIND_DAYS))
}

fn shown(s: Saved, stored: &HashSet<String>, today: NaiveDate) -> Credential {
    Credential {
        stored: stored.contains(&s.id),
        in_env: !s.project.is_empty() && is_name(&s.name),
        due: s.rotate_by.as_deref().is_some_and(|d| is_due(d, today)),
        id: s.id,
        project: s.project,
        name: s.name,
        changed_at: s.changed_at,
        rotate_by: s.rotate_by,
    }
}

/// Nine in the morning a week before; if that has passed, on the day itself; else never.
fn remind_at(clock: &dyn Clock, day: NaiveDate) -> Option<i64> {
    [day.checked_sub_days(Days::new(REMIND_DAYS))?, day]
        .into_iter()
        .map(|d| start_of_day_ms(clock, d) + 9 * 3_600_000)
        .find(|at| *at > clock.now_ms())
}

/// The name only: the reminder is shown on screen, over other apps.
pub fn reminder_title(name: &str) -> String {
    format!("Time to change “{name}”")
}

fn clean_name(name: &str) -> Result<String> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > NAME_MAX || has_hidden(name) {
        return Err(AppError::validation(
            "name",
            format!("Give it a name of at most {NAME_MAX} characters."),
        ));
    }
    Ok(name.to_owned())
}

/// Every credential, by project and name. `stored`: the ids the vault has a value for.
pub async fn list(
    db: &Database,
    clock: &dyn Clock,
    stored: HashSet<String>,
) -> Result<Vec<Credential>> {
    let today = clock.today();
    db.read(move |conn| {
        let rows = conn
            .prepare(&format!(
                "SELECT {COLUMNS} FROM credentials ORDER BY project = '', project COLLATE NOCASE, name COLLATE NOCASE, id"
            ))?
            .query_map([], from_row)?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        Ok(rows.into_iter().map(|s| shown(s, &stored, today)).collect())
    })
    .await
}

/// Whether the database knows of a stored value: then there must be a vault.
pub async fn any_stored(db: &Database) -> Result<bool> {
    db.read(|conn| {
        Ok(conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM credentials WHERE changed_at IS NOT NULL)",
            [],
            |r| r.get(0),
        )?)
    })
    .await
}

fn taken(tx: &Connection, project: &str, name: &str, except: &str) -> Result<()> {
    let taken: bool = tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM credentials WHERE project = ?1 AND name = ?2 AND id <> ?3)",
        params![project, name, except],
        |r| r.get(0),
    )?;
    if taken {
        return Err(
            AppError::conflict("There is already one with that name here.").with_field("name"),
        );
    }
    Ok(())
}

fn sync_reminder(
    tx: &Connection,
    clock_now: i64,
    s: &Saved,
    at: Option<i64>,
) -> Result<Vec<Event>> {
    let title = reminder_title(&s.name);
    let (id, events) = reminders::replace_linked(
        tx,
        clock_now,
        s.reminder_id.clone(),
        at.map(|at| (title.as_str(), at)),
    )?;
    tx.execute(
        "UPDATE credentials SET reminder_id = ?2 WHERE id = ?1",
        params![s.id, id],
    )?;
    Ok(events)
}

/// Add a credential or change its name, project or date. Returns its id.
pub async fn save(db: &Database, clock: &dyn Clock, input: CredentialInput) -> Result<String> {
    let name = clean_name(&input.name)?;
    let project = match input.project.trim() {
        "" => String::new(),
        p => clean_project(p)?,
    };
    let day = input
        .rotate_by
        .as_deref()
        .filter(|d| !d.is_empty())
        .map(|d| parse_day(d).ok_or_else(|| AppError::validation("rotate_by", "Pick a date.")))
        .transpose()?;
    let at = day.and_then(|d| remind_at(clock, d));
    let rotate_by = day.map(|d| d.format("%Y-%m-%d").to_string());
    let now = clock.now_ms();
    db.write(move |tx| {
        let (id, old) = match input.id {
            Some(id) => (id.clone(), Some(load(tx, &id)?)),
            None => (new_id(), None),
        };
        taken(tx, &project, &name, &id)?;
        tx.execute(
            "INSERT INTO credentials (id, project, name, rotate_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET project = ?2, name = ?3, rotate_by = ?4",
            params![id, project, name, rotate_by, now],
        )?;
        // The reminder is touched only when it would say something else, so one that was already
        // shown or ticked off doesn't come back after a small edit.
        let same = old
            .as_ref()
            .map_or(rotate_by.is_none(), |o| o.name == name && o.rotate_by == rotate_by);
        let events = if same {
            vec![]
        } else {
            sync_reminder(tx, now, &load(tx, &id)?, at)?
        };
        Ok((id, events))
    })
    .await
}

/// New values were stored for these. A date that was due has been answered, so it is cleared
/// (with its reminder), unless `keep_date`: the person just picked it.
pub async fn changed(
    db: &Database,
    clock: &dyn Clock,
    ids: Vec<String>,
    keep_date: bool,
) -> Result<()> {
    let (now, today) = (clock.now_ms(), clock.today());
    db.write(move |tx| {
        let mut events = Vec::new();
        for id in ids {
            tx.execute(
                "UPDATE credentials SET changed_at = ?2 WHERE id = ?1",
                params![id, now],
            )?;
            let s = load(tx, &id)?;
            if !keep_date && s.rotate_by.as_deref().is_some_and(|d| is_due(d, today)) {
                tx.execute(
                    "UPDATE credentials SET rotate_by = NULL WHERE id = ?1",
                    [&id],
                )?;
                events.extend(sync_reminder(tx, now, &s, None)?);
            }
        }
        Ok(((), events))
    })
    .await
}

/// Its value must be out of the vault already.
pub async fn delete(db: &Database, clock: &dyn Clock, id: &str) -> Result<()> {
    let (id, now) = (id.to_owned(), clock.now_ms());
    db.write(move |tx| {
        let s = load(tx, &id)?;
        let (_, events) = reminders::replace_linked(tx, now, s.reminder_id, None)?;
        tx.execute("DELETE FROM credentials WHERE id = ?1", [id])?;
        Ok(((), events))
    })
    .await
}

/// The vault was thrown away: the names stay, without values.
pub async fn forget_values(db: &Database) -> Result<()> {
    db.write(|tx| {
        tx.execute("UPDATE credentials SET changed_at = NULL", [])?;
        Ok(((), vec![]))
    })
    .await
}

/// Add these names to a project. Returns `(id, name)` for all of them, the ones already there
/// included.
pub async fn add_names(
    db: &Database,
    clock: &dyn Clock,
    project: &str,
    names: Vec<String>,
) -> Result<Vec<(String, String)>> {
    let (project, now) = (clean_project(project)?, clock.now_ms());
    if names.iter().any(|n| !is_name(n)) {
        return Err(AppError::validation(
            "name",
            "A variable's name has only letters, digits and _, and doesn't start with a digit.",
        ));
    }
    db.write(move |tx| {
        for name in &names {
            tx.execute(
                "INSERT INTO credentials (id, project, name, created_at) VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(project, name) DO NOTHING",
                params![new_id(), project, name, now],
            )?;
        }
        let all = tx
            .prepare("SELECT id, name FROM credentials WHERE project = ?1")?
            .query_map([&project], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<rusqlite::Result<Vec<(String, String)>>>()?;
        if all.len() > NAMES_MAX {
            return Err(AppError::validation(
                "name",
                format!("A project can have {NAMES_MAX} names."),
            ));
        }
        let picked = all.into_iter().filter(|(_, n)| names.contains(n)).collect();
        Ok((picked, vec![]))
    })
    .await
}

#[cfg(test)]
mod tests {
    use chrono_tz::Tz;

    use super::*;
    use crate::bus::EventBus;
    use crate::clock::FakeClock;
    use crate::error::ErrorCode;

    fn setup() -> (tempfile::TempDir, Database, FakeClock) {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("pluto.db"), EventBus::default()).unwrap();
        let day = NaiveDate::from_ymd_opt(2027, 1, 10).unwrap();
        (
            dir,
            db,
            FakeClock::at_local(Tz::Europe__Berlin, day, 12, 0, 0),
        )
    }
    fn input(project: &str, name: &str, rotate_by: Option<&str>) -> CredentialInput {
        CredentialInput {
            id: None,
            project: project.into(),
            name: name.into(),
            rotate_by: rotate_by.map(Into::into),
        }
    }
    async fn all(db: &Database, clock: &FakeClock) -> Vec<Credential> {
        list(db, clock, HashSet::new()).await.unwrap()
    }
    async fn reminders_now(db: &Database) -> Vec<(String, i64)> {
        db.read(|c| {
            Ok(
                c.prepare("SELECT title, remind_at FROM reminders ORDER BY remind_at")?
                    .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
                    .collect::<rusqlite::Result<_>>()?,
            )
        })
        .await
        .unwrap()
    }
    fn at(clock: &FakeClock, y: i32, m: u32, d: u32) -> i64 {
        FakeClock::at_local(
            clock.tz(),
            NaiveDate::from_ymd_opt(y, m, d).unwrap(),
            9,
            0,
            0,
        )
        .now_ms()
    }

    #[tokio::test]
    async fn names_are_kept_per_project_and_say_what_belongs_in_env() {
        let (_d, db, clock) = setup();
        let a = save(&db, &clock, input("Pluto", " API_KEY ", None))
            .await
            .unwrap();
        save(&db, &clock, input("Pluto", "Admin login", None))
            .await
            .unwrap();
        save(&db, &clock, input("", "API_KEY", None)).await.unwrap();
        let err = save(&db, &clock, input("Pluto", "API_KEY", None))
            .await
            .unwrap_err();
        assert_eq!(err.code, ErrorCode::Conflict);
        for bad in ["", "two\nlines", &"x".repeat(101)] {
            assert!(save(&db, &clock, input("P", bad, None)).await.is_err());
        }
        let list = super::list(&db, &clock, HashSet::from([a.clone()]))
            .await
            .unwrap();
        let brief: Vec<_> = list
            .iter()
            .map(|c| (c.project.as_str(), c.name.as_str(), c.in_env, c.stored))
            .collect();
        assert_eq!(
            brief,
            [
                ("Pluto", "Admin login", false, false),
                ("Pluto", "API_KEY", true, true),
                ("", "API_KEY", false, false)
            ]
        );
        let names = vec!["API_KEY".to_owned(), "NEW".to_owned()];
        let got = add_names(&db, &clock, "Pluto", names).await.unwrap();
        assert_eq!(got.len(), 2);
        assert!(got.iter().any(|(id, _)| *id == a), "the one there is kept");
        assert!(add_names(&db, &clock, "Pluto", vec!["BAD-NAME".into()])
            .await
            .is_err());
        delete(&db, &clock, &a).await.unwrap();
        assert!(delete(&db, &clock, &a).await.is_err());
    }

    #[tokio::test]
    async fn the_reminder_comes_a_week_before_at_nine_and_shows_the_name_only() {
        let (_d, db, clock) = setup();
        let id = save(&db, &clock, input("Pluto", "API_KEY", Some("2027-03-01")))
            .await
            .unwrap();
        let title = "Time to change “API_KEY”".to_owned();
        assert_eq!(
            reminders_now(&db).await,
            [(title.clone(), at(&clock, 2027, 2, 22))]
        );

        // Less than a week left: on the day itself. Today or earlier: none, it is on the list.
        let mut edit = input("Pluto", "API_KEY", Some("2027-01-12"));
        edit.id = Some(id.clone());
        save(&db, &clock, edit.clone()).await.unwrap();
        assert_eq!(reminders_now(&db).await, [(title, at(&clock, 2027, 1, 12))]);
        assert!(all(&db, &clock).await[0].due);
        edit.rotate_by = Some("2027-01-09".into());
        save(&db, &clock, edit.clone()).await.unwrap();
        assert!(reminders_now(&db).await.is_empty());
        assert!(all(&db, &clock).await[0].due);

        // A new name is on the reminder too; no date, no reminder.
        edit.rotate_by = Some("2027-06-01".into());
        edit.name = "API_KEY_2".into();
        save(&db, &clock, edit.clone()).await.unwrap();
        assert_eq!(reminders_now(&db).await[0].0, "Time to change “API_KEY_2”");
        assert!(!all(&db, &clock).await[0].due);
        edit.rotate_by = Some(String::new());
        save(&db, &clock, edit.clone()).await.unwrap();
        assert!(reminders_now(&db).await.is_empty());
        for bad in ["tomorrow", "2027-02-30", "2027-1-2"] {
            edit.rotate_by = Some(bad.into());
            assert!(save(&db, &clock, edit.clone()).await.is_err(), "{bad}");
        }
    }

    #[tokio::test]
    async fn a_reminder_already_shown_stays_shown_and_one_the_person_deleted_stays_deleted() {
        let (_d, db, clock) = setup();
        let id = save(&db, &clock, input("P", "K", Some("2027-03-01")))
            .await
            .unwrap();
        db.write(|tx| {
            tx.execute("UPDATE reminders SET fired_at = 5", [])?;
            Ok(((), vec![]))
        })
        .await
        .unwrap();
        let mut edit = input("Other project", "K", Some("2027-03-01"));
        edit.id = Some(id.clone());
        save(&db, &clock, edit).await.unwrap();
        let fired: Option<i64> = db
            .read(|c| Ok(c.query_row("SELECT fired_at FROM reminders", [], |r| r.get(0))?))
            .await
            .unwrap();
        assert_eq!(fired, Some(5));
        db.write(|tx| {
            tx.execute("DELETE FROM reminders", [])?;
            Ok(((), vec![]))
        })
        .await
        .unwrap();
        delete(&db, &clock, &id).await.unwrap();
    }

    #[tokio::test]
    async fn a_new_value_answers_a_due_date_but_not_a_far_one_or_one_just_picked() {
        let (_d, db, clock) = setup();
        let due = save(&db, &clock, input("P", "DUE", Some("2027-01-15")))
            .await
            .unwrap();
        let far = save(&db, &clock, input("P", "FAR", Some("2027-08-01")))
            .await
            .unwrap();
        assert!(!any_stored(&db).await.unwrap());
        changed(&db, &clock, vec![due.clone(), far], true)
            .await
            .unwrap();
        assert!(all(&db, &clock).await.iter().all(|c| c.rotate_by.is_some()));
        let ids = all(&db, &clock).await.into_iter().map(|c| c.id).collect();
        changed(&db, &clock, ids, false).await.unwrap();
        let list = all(&db, &clock).await;
        assert_eq!(list[0].rotate_by, None);
        assert!(!list[0].due && list[0].changed_at.is_some());
        assert!(list[1].rotate_by.is_some());
        assert_eq!(reminders_now(&db).await.len(), 1);
        assert!(any_stored(&db).await.unwrap());
        forget_values(&db).await.unwrap();
        assert!(!any_stored(&db).await.unwrap());
        assert_eq!(all(&db, &clock).await.len(), 2, "the names stay");
    }

    #[tokio::test]
    async fn a_renamed_project_takes_its_credentials_unless_two_would_clash() {
        let (_d, db, clock) = setup();
        save(&db, &clock, input("Old", "KEY", None)).await.unwrap();
        save(&db, &clock, input("Taken", "KEY", None))
            .await
            .unwrap();
        let err = crate::workspace::rename_project(&db, "Old", "Taken")
            .await
            .unwrap_err();
        assert!(err.message.contains("KEY"));
        crate::workspace::rename_project(&db, "Old", "New")
            .await
            .unwrap();
        crate::workspace::forget_project(&db, "New").await.unwrap();
        let projects: Vec<_> = all(&db, &clock)
            .await
            .into_iter()
            .map(|c| c.project)
            .collect();
        assert_eq!(
            projects,
            ["New", "Taken"],
            "forgetting a project keeps its credentials"
        );
    }
}
