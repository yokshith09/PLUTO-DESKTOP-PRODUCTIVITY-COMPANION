//! A project's setup checklist (FR-14): steps with an optional command to copy, and the software
//! the project needs. Pluto never runs a step's command; the page only offers to copy it.

use rusqlite::{params, Connection, Row};
use serde::{Deserialize, Serialize};

use super::{clean_project, has_hidden, tools};
use crate::clock::Clock;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::ids::new_id;

pub const TEXT_MAX: usize = 200;
pub const COMMAND_MAX: usize = 500;
pub const STEPS_MAX: usize = 60;
pub const WANT_MAX: usize = 40;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct SetupStep {
    pub id: String,
    pub text: String,
    /// Shown with a Copy button. Never run by Pluto.
    pub command: Option<String>,
    pub done: bool,
}

/// A program the project needs, and which version ("" = any).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct SetupTool {
    /// One of the built-in list ([`tools::TOOLS`]).
    pub tool: String,
    pub want: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ProjectSetup {
    pub steps: Vec<SetupStep>,
    pub tools: Vec<SetupTool>,
}

/// A step to add: typed by the person, or suggested from the project's files.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct StepInput {
    pub text: String,
    pub command: Option<String>,
}

fn clean_step(input: StepInput) -> Result<StepInput> {
    let text = input.text.trim().to_owned();
    if text.is_empty() {
        return Err(AppError::validation("text", "Say what the step is."));
    }
    if text.chars().count() > TEXT_MAX || has_hidden(&text) {
        return Err(AppError::validation(
            "text",
            format!("Keep a step to one line of at most {TEXT_MAX} characters."),
        ));
    }
    let command = input
        .command
        .map(|c| c.trim().to_owned())
        .filter(|c| !c.is_empty());
    if command
        .as_ref()
        .is_some_and(|c| c.chars().count() > COMMAND_MAX || has_hidden(c))
    {
        // One line on purpose: pasting several lines into a terminal runs them at once.
        return Err(AppError::validation(
            "command",
            format!("Keep a command to one line of at most {COMMAND_MAX} characters."),
        ));
    }
    Ok(StepInput { text, command })
}

fn step_from(r: &Row) -> rusqlite::Result<SetupStep> {
    Ok(SetupStep {
        id: r.get(0)?,
        text: r.get(1)?,
        command: r.get(2)?,
        done: r.get(3)?,
    })
}

fn load(conn: &Connection, project: &str) -> Result<ProjectSetup> {
    let steps = conn
        .prepare(
            "SELECT id, text, command, done_at IS NOT NULL FROM setup_steps
              WHERE project = ?1 ORDER BY position, id",
        )?
        .query_map([project], step_from)?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let mut tools: Vec<SetupTool> = conn
        .prepare("SELECT tool, want FROM setup_tools WHERE project = ?1")?
        .query_map([project], |r| {
            Ok(SetupTool {
                tool: r.get(0)?,
                want: r.get(1)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    // Always in the built-in list's order; an unknown one (from a newer Pluto's export) is hidden.
    tools.retain(|t| tools::find(&t.tool).is_some());
    tools.sort_by_key(|t| tools::TOOLS.iter().position(|k| k.id == t.tool));
    Ok(ProjectSetup { steps, tools })
}

pub async fn get(db: &Database, project: &str) -> Result<ProjectSetup> {
    let project = clean_project(project)?;
    db.read(move |conn| load(conn, &project)).await
}

/// Add steps and software in one go. Steps already in the list (same text and command) are
/// skipped; a program already there takes the new version.
pub async fn add(
    db: &Database,
    clock: &dyn Clock,
    project: &str,
    steps: Vec<StepInput>,
    software: Vec<SetupTool>,
) -> Result<ProjectSetup> {
    let project = clean_project(project)?;
    let steps = steps
        .into_iter()
        .map(clean_step)
        .collect::<Result<Vec<_>>>()?;
    for t in &software {
        if tools::find(&t.tool).is_none() {
            return Err(AppError::validation(
                "tool",
                "Pluto can't look for that program.",
            ));
        }
        if t.want.chars().count() > WANT_MAX || has_hidden(&t.want) {
            return Err(AppError::validation(
                "want",
                "Write the version like 22, >=22 or ^20.1.",
            ));
        }
    }
    let now = clock.now_ms();
    db.write(move |tx| {
        let have = load(tx, &project)?.steps;
        let new: Vec<StepInput> = steps
            .into_iter()
            .filter(|s| {
                !have
                    .iter()
                    .any(|h| h.text == s.text && h.command == s.command)
            })
            .collect();
        if have.len() + new.len() > STEPS_MAX {
            return Err(AppError::validation(
                "text",
                format!("A project can have {STEPS_MAX} steps."),
            ));
        }
        let last: i64 = tx.query_row(
            "SELECT COALESCE(MAX(position), 0) FROM setup_steps WHERE project = ?1",
            [&project],
            |r| r.get(0),
        )?;
        for (i, s) in new.into_iter().enumerate() {
            tx.execute(
                "INSERT INTO setup_steps (id, project, text, command, position, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![
                    new_id(),
                    project,
                    s.text,
                    s.command,
                    last + 1 + i as i64,
                    now
                ],
            )?;
        }
        for t in software {
            tx.execute(
                "INSERT INTO setup_tools (project, tool, want, created_at) VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(project, tool) DO UPDATE SET want = excluded.want",
                params![project, t.tool, t.want.trim(), now],
            )?;
        }
        Ok((load(tx, &project)?, vec![]))
    })
    .await
}

fn gone() -> AppError {
    AppError::not_found("That step is no longer there.")
}

pub async fn step_update(db: &Database, id: &str, input: StepInput) -> Result<()> {
    let (id, s) = (id.to_owned(), clean_step(input)?);
    db.write(move |tx| {
        let n = tx.execute(
            "UPDATE setup_steps SET text = ?2, command = ?3 WHERE id = ?1",
            params![id, s.text, s.command],
        )?;
        if n == 0 {
            return Err(gone());
        }
        Ok(((), vec![]))
    })
    .await
}

pub async fn step_done(db: &Database, clock: &dyn Clock, id: &str, done: bool) -> Result<()> {
    let (id, at) = (id.to_owned(), done.then(|| clock.now_ms()));
    db.write(move |tx| {
        if tx.execute(
            "UPDATE setup_steps SET done_at = ?2 WHERE id = ?1",
            params![id, at],
        )? == 0
        {
            return Err(gone());
        }
        Ok(((), vec![]))
    })
    .await
}

pub async fn step_delete(db: &Database, id: &str) -> Result<()> {
    let id = id.to_owned();
    db.write(move |tx| {
        tx.execute("DELETE FROM setup_steps WHERE id = ?1", [id])?;
        Ok(((), vec![]))
    })
    .await
}

/// Swap a step with its neighbour. At the end of the list nothing happens.
pub async fn step_move(db: &Database, id: &str, up: bool) -> Result<()> {
    let id = id.to_owned();
    db.write(move |tx| {
        let project: String = tx
            .query_row(
                "SELECT project FROM setup_steps WHERE id = ?1",
                [&id],
                |r| r.get(0),
            )
            .map_err(|_| gone())?;
        let mut ids: Vec<String> = load(tx, &project)?
            .steps
            .into_iter()
            .map(|s| s.id)
            .collect();
        let at = ids.iter().position(|i| *i == id).ok_or_else(gone)?;
        let to = if up {
            at.checked_sub(1)
        } else {
            Some(at + 1).filter(|t| *t < ids.len())
        };
        if let Some(to) = to {
            ids.swap(at, to);
            for (position, id) in ids.iter().enumerate() {
                tx.execute(
                    "UPDATE setup_steps SET position = ?2 WHERE id = ?1",
                    params![id, position as i64 + 1],
                )?;
            }
        }
        Ok(((), vec![]))
    })
    .await
}

pub async fn tool_remove(db: &Database, project: &str, tool: &str) -> Result<()> {
    let (project, tool) = (clean_project(project)?, tool.to_owned());
    db.write(move |tx| {
        tx.execute(
            "DELETE FROM setup_tools WHERE project = ?1 AND tool = ?2",
            params![project, tool],
        )?;
        Ok(((), vec![]))
    })
    .await
}

#[cfg(test)]
mod tests {
    use chrono_tz::Tz;

    use super::*;
    use crate::bus::EventBus;
    use crate::clock::FakeClock;

    fn db() -> (tempfile::TempDir, Database, FakeClock) {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("pluto.db"), EventBus::default()).unwrap();
        (dir, db, FakeClock::new(1_000, Tz::UTC))
    }
    fn step(text: &str, command: Option<&str>) -> StepInput {
        StepInput {
            text: text.into(),
            command: command.map(Into::into),
        }
    }
    fn tool(tool: &str, want: &str) -> SetupTool {
        SetupTool {
            tool: tool.into(),
            want: want.into(),
        }
    }

    #[tokio::test]
    async fn steps_are_added_once_ticked_edited_moved_and_deleted() {
        let (_d, db, clock) = db();
        let s = add(
            &db,
            &clock,
            "Pluto",
            vec![
                step(" Install ", Some("pnpm install")),
                step("Read the docs", Some("  ")),
            ],
            vec![],
        )
        .await
        .unwrap();
        assert_eq!(s.steps[0].text, "Install");
        assert_eq!(s.steps[1].command, None, "a blank command is no command");
        // The same suggestion again changes nothing.
        let s = add(
            &db,
            &clock,
            "Pluto",
            vec![step("Install", Some("pnpm install"))],
            vec![],
        )
        .await
        .unwrap();
        assert_eq!(s.steps.len(), 2);

        let (a, b) = (s.steps[0].id.clone(), s.steps[1].id.clone());
        step_done(&db, &clock, &a, true).await.unwrap();
        step_update(&db, &a, step("Install packages", None))
            .await
            .unwrap();
        step_move(&db, &a, false).await.unwrap();
        step_move(&db, &a, false).await.unwrap(); // already last
        let s = get(&db, "Pluto").await.unwrap();
        assert_eq!(s.steps.iter().map(|s| &s.id).collect::<Vec<_>>(), [&b, &a]);
        assert!(s.steps[1].done && s.steps[1].text == "Install packages");
        step_move(&db, &a, true).await.unwrap();
        assert_eq!(get(&db, "Pluto").await.unwrap().steps[0].id, a);
        step_delete(&db, &a).await.unwrap();
        assert!(step_done(&db, &clock, &a, true).await.is_err());
        assert!(step_move(&db, &a, true).await.is_err());
        assert!(get(&db, "Other").await.unwrap().steps.is_empty());
    }

    #[tokio::test]
    async fn bad_steps_and_unknown_programs_are_refused_whole() {
        let (_d, db, clock) = db();
        for bad in [
            step("", None),
            step(&"x".repeat(TEXT_MAX + 1), None),
            step("two\nlines", None),
            step("ok", Some("echo hi\nrm -rf ~")),
            step("ok", Some("echo \u{202E}hidden")),
            step("ok", Some(&"x".repeat(COMMAND_MAX + 1))),
        ] {
            assert!(add(&db, &clock, "P", vec![step("Fine", None), bad], vec![])
                .await
                .is_err());
        }
        assert!(add(&db, &clock, "P", vec![], vec![tool("../../evil", "")])
            .await
            .is_err());
        assert!(add(
            &db,
            &clock,
            "P",
            vec![],
            vec![tool("node", &"2".repeat(41))]
        )
        .await
        .is_err());
        assert!(add(&db, &clock, " ", vec![], vec![]).await.is_err());
        assert_eq!(
            get(&db, "P").await.unwrap(),
            ProjectSetup::default(),
            "nothing half-added"
        );
        let many = (0..=STEPS_MAX)
            .map(|i| step(&format!("s{i}"), None))
            .collect();
        assert!(add(&db, &clock, "P", many, vec![]).await.is_err());
    }

    #[tokio::test]
    async fn software_keeps_the_built_in_order_and_takes_a_new_version() {
        let (_d, db, clock) = db();
        add(
            &db,
            &clock,
            "P",
            vec![],
            vec![tool("docker", ""), tool("node", "20")],
        )
        .await
        .unwrap();
        let s = add(&db, &clock, "P", vec![], vec![tool("node", " >=22 ")])
            .await
            .unwrap();
        assert_eq!(s.tools, [tool("node", ">=22"), tool("docker", "")]);
        tool_remove(&db, "P", "node").await.unwrap();
        assert_eq!(get(&db, "P").await.unwrap().tools, [tool("docker", "")]);
    }

    #[tokio::test]
    async fn a_renamed_project_keeps_its_setup_and_a_removed_one_loses_it() {
        let (_d, db, clock) = db();
        add(
            &db,
            &clock,
            "Old",
            vec![step("Install", None)],
            vec![tool("node", "")],
        )
        .await
        .unwrap();
        crate::workspace::rename_project(&db, "Old", "New")
            .await
            .unwrap();
        assert!(get(&db, "Old").await.unwrap().steps.is_empty());
        let s = get(&db, "New").await.unwrap();
        assert_eq!((s.steps.len(), s.tools.len()), (1, 1));
        crate::workspace::forget_project(&db, "New").await.unwrap();
        assert_eq!(get(&db, "New").await.unwrap(), ProjectSetup::default());
    }
}
