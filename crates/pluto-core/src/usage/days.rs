//! What the Time tab draws (FR-115): every stretch in order, days added up, and the person's own
//! categories.
//!
//! Everything starts from one list, [`cut`]: the foreground app sessions in order, with a
//! browser's session split at the sites seen in it. A site never adds time of its own, it only
//! says which category that part of the browser's time belongs to, so the pieces always add up to
//! the app total and nothing counts twice.
//!
//! The person's category for an app is kept in the preference [`APP_CATEGORIES_PREF`] and applied
//! when reading, so a change also covers the past and the recorded rows stay as they were. A
//! site's category lives in the `domains` table, as before.

use std::collections::{BTreeMap, HashMap};

use chrono::{DateTime, NaiveDate, Utc};
use chrono_tz::Tz;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use super::{
    category_for, category_for_domain, check_category, check_range, clean_name, AppSession,
    UsageService,
};
use super::{IDLE_THRESHOLD_MS, MIN_SESSION_MS};
use crate::clock::first_instant_of;
use crate::error::Result;
use crate::events::Event;

/// `{"Photoshop": "Notes"}`: the apps the person moved to another category.
pub const APP_CATEGORIES_PREF: &str = "usage.app_categories";
/// Looking at something else for less than this doesn't end a stretch in one app.
pub const GLANCE_MS: i64 = 60 * 1000;

pub type AppCategories = BTreeMap<String, String>;

/// One uninterrupted piece of time: an app, or one site in a browser.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct UsageSpan {
    pub app: String,
    /// The site, when the app is a browser and the site is known.
    pub site: Option<String>,
    pub category: String,
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub started_at: i64,
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub ended_at: i64,
}

/// Time in one app that belongs to one category. A browser can have several (one per category of
/// the sites seen in it); the parts of a range add up to its total.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct UsagePart {
    pub app: String,
    pub category: String,
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub seconds: i64,
}

/// The longest time in one app without leaving it for [`GLANCE_MS`] or more.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct UsageStretch {
    pub app: String,
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub started_at: i64,
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub ended_at: i64,
}

/// One local day with something recorded.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct UsageDay {
    /// Local calendar day, `YYYY-MM-DD`.
    pub date: String,
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub total_seconds: i64,
    /// Longest first.
    pub parts: Vec<UsagePart>,
    /// How often the app in front changed while working; coming back from a break is not one.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub switches: i64,
    pub longest: Option<UsageStretch>,
}

/// A stretch on one site, as recorded.
#[derive(Debug, Clone, PartialEq, Eq)]
struct SiteStretch {
    browser: String,
    domain: String,
    category: String,
    started_at: i64,
    ended_at: i64,
}

/// Both kinds of rows inside a range, clipped to it, oldest first.
#[derive(Debug, Default)]
pub(super) struct Recorded {
    apps: Vec<AppSession>,
    sites: Vec<SiteStretch>,
}

pub(super) fn app_categories(conn: &Connection) -> Result<AppCategories> {
    let stored: Option<String> = conn
        .query_row(
            "SELECT value FROM user_preferences WHERE key = ?1",
            [APP_CATEGORIES_PREF],
            |r| r.get(0),
        )
        .optional()?;
    // Anything unreadable, or a category this version doesn't know, falls back to Pluto's own choice.
    let mut chosen: AppCategories = stored
        .and_then(|v| serde_json::from_str(&v).ok())
        .unwrap_or_default();
    chosen.retain(|_, category| check_category(category).is_ok());
    Ok(chosen)
}

pub(super) fn read_recorded(conn: &Connection, from: i64, to: i64) -> Result<Recorded> {
    let chosen = app_categories(conn)?;
    let mut stmt = conn.prepare(
        "SELECT app, category, is_browser, MAX(started_at, ?1), MIN(ended_at, ?2) FROM app_sessions
         WHERE started_at < ?2 AND ended_at > ?1 AND ended_at > started_at
         ORDER BY started_at, ended_at",
    )?;
    let apps = stmt
        .query_map(params![from, to], |r| {
            let app: String = r.get(0)?;
            Ok(AppSession {
                category: match chosen.get(&app) {
                    Some(c) => c.clone(),
                    None => r.get(1)?,
                },
                app,
                is_browser: r.get::<_, i64>(2)? != 0,
                started_at: r.get(3)?,
                ended_at: r.get(4)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let mut stmt = conn.prepare(
        // The site in front right now is only in the journal until it closes; without it an hour on
        // one site would count as the browser's own category for that whole hour.
        "WITH seen AS (
             SELECT browser, domain, started_at, ended_at FROM domain_sessions
             UNION ALL
             SELECT browser, name, started_at, last_seen FROM usage_open WHERE kind = 'site')
         SELECT d.browser, d.domain, m.category, MAX(d.started_at, ?1), MIN(d.ended_at, ?2)
         FROM seen d LEFT JOIN domains m ON m.domain = d.domain
         WHERE d.started_at < ?2 AND d.ended_at > ?1 AND d.ended_at > d.started_at
         ORDER BY MAX(d.started_at, ?1), d.ended_at",
    )?;
    let sites = stmt
        .query_map(params![from, to], |r| {
            let domain: String = r.get(1)?;
            Ok(SiteStretch {
                browser: r.get(0)?,
                category: r
                    .get::<_, Option<String>>(2)?
                    .unwrap_or_else(|| category_for_domain(&domain).to_owned()),
                domain,
                started_at: r.get(3)?,
                ended_at: r.get(4)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(Recorded { apps, sites })
}

impl Recorded {
    /// Add what the collector still holds in memory (the part inside `[from, to)`).
    pub(super) fn add_unsaved<'a>(
        &mut self,
        unsaved: impl Iterator<Item = &'a AppSession>,
        chosen: &AppCategories,
        from: i64,
        to: i64,
    ) {
        for s in unsaved {
            let (started_at, ended_at) = (s.started_at.max(from), s.ended_at.min(to));
            if ended_at - started_at < MIN_SESSION_MS {
                continue;
            }
            let mut s = AppSession {
                started_at,
                ended_at,
                ..s.clone()
            };
            if let Some(c) = chosen.get(&s.app) {
                s.category.clone_from(c);
            }
            self.apps.push(s);
        }
        self.apps.sort_by_key(|s| (s.started_at, s.ended_at));
    }
}

/// The app sessions in order, each browser session split where the site changed. Time in a browser
/// with no known site keeps the browser's own category.
pub(super) fn cut(rec: &Recorded) -> Vec<UsageSpan> {
    let mut by_browser: HashMap<&str, Vec<&SiteStretch>> = HashMap::new();
    for site in &rec.sites {
        by_browser.entry(&site.browser).or_default().push(site);
    }
    let mut first: HashMap<&str, usize> = HashMap::new();
    let mut out = Vec::with_capacity(rec.apps.len());
    for s in &rec.apps {
        let piece = |site: Option<&SiteStretch>, started_at: i64, ended_at: i64| UsageSpan {
            app: s.app.clone(),
            site: site.map(|x| x.domain.clone()),
            category: site.map_or_else(|| s.category.clone(), |x| x.category.clone()),
            started_at,
            ended_at,
        };
        let mut at = s.started_at;
        if let Some(sites) = by_browser.get(s.app.as_str()).filter(|_| s.is_browser) {
            // Both lists are in time order, so sites that ended before this session are done with.
            let i = first.entry(s.app.as_str()).or_default();
            while sites.get(*i).is_some_and(|x| x.ended_at <= s.started_at) {
                *i += 1;
            }
            for site in sites[*i..].iter().take_while(|x| x.started_at < s.ended_at) {
                let (a, b) = (site.started_at.max(at), site.ended_at.min(s.ended_at));
                if b <= a {
                    continue;
                }
                if a > at {
                    out.push(piece(None, at, a));
                }
                out.push(piece(Some(site), a, b));
                at = b;
            }
        }
        if at < s.ended_at {
            out.push(piece(None, at, s.ended_at));
        }
    }
    out
}

/// Seconds per app and category, longest first.
pub(super) fn parts(spans: &[UsageSpan]) -> Vec<UsagePart> {
    let mut by: HashMap<(&str, &str), i64> = HashMap::new();
    for s in spans {
        *by.entry((&s.app, &s.category)).or_default() += s.ended_at - s.started_at;
    }
    let mut out: Vec<UsagePart> = by
        .into_iter()
        .filter(|(_, ms)| *ms >= 1000)
        .map(|((app, category), ms)| UsagePart {
            app: app.to_owned(),
            category: category.to_owned(),
            seconds: ms / 1000,
        })
        .collect();
    out.sort_by(|a, b| {
        b.seconds
            .cmp(&a.seconds)
            .then_with(|| a.app.cmp(&b.app))
            .then_with(|| a.category.cmp(&b.category))
    });
    out
}

/// How often the app in front changed. A gap as long as "away" (or more) means a break, and the
/// first app after a break isn't a switch.
fn switches(apps: &[(&str, i64, i64)]) -> i64 {
    apps.windows(2)
        .filter(|w| w[0].0 != w[1].0 && w[1].1 - w[0].2 < IDLE_THRESHOLD_MS as i64)
        .count() as i64
}

/// The longest stretch in one app; away from it for less than [`GLANCE_MS`] doesn't end it.
fn longest(apps: &[(&str, i64, i64)]) -> Option<UsageStretch> {
    let mut open: HashMap<&str, (i64, i64)> = HashMap::new();
    let mut best: Option<(&str, i64, i64)> = None;
    for &(app, start, end) in apps {
        let run = open.entry(app).or_insert((start, end));
        if start - run.1 < GLANCE_MS {
            run.1 = run.1.max(end);
        } else {
            *run = (start, end);
        }
        if best.is_none_or(|(_, s, e)| run.1 - run.0 > e - s) {
            best = Some((app, run.0, run.1));
        }
    }
    best.map(|(app, started_at, ended_at)| UsageStretch {
        app: app.to_owned(),
        started_at,
        ended_at,
    })
}

fn local_day(tz: Tz, ms: i64) -> NaiveDate {
    DateTime::<Utc>::from_timestamp_millis(ms)
        .unwrap_or_default()
        .with_timezone(&tz)
        .date_naive()
}

/// Split spans at local midnights and add each day up. A day is as long as it really was (23 or 25
/// hours when the clocks change); days with nothing recorded are left out.
fn by_day(tz: Tz, spans: Vec<UsageSpan>) -> Vec<UsageDay> {
    let mut days: BTreeMap<NaiveDate, Vec<UsageSpan>> = BTreeMap::new();
    // Spans come in order, so the day a span starts in is nearly always the one just used.
    let mut today: Option<(NaiveDate, i64, i64)> = None;
    for mut span in spans {
        while span.started_at < span.ended_at {
            let (date, _, end) = match today {
                Some(d) if (d.1..d.2).contains(&span.started_at) => d,
                _ => {
                    let date = local_day(tz, span.started_at);
                    let next = date.succ_opt().unwrap_or(NaiveDate::MAX);
                    let d = (date, first_instant_of(tz, date), first_instant_of(tz, next));
                    today = Some(d);
                    d
                }
            };
            // Never stand still, whatever a time zone table says.
            let until = if end > span.started_at {
                span.ended_at.min(end)
            } else {
                span.ended_at
            };
            days.entry(date).or_default().push(UsageSpan {
                ended_at: until,
                ..span.clone()
            });
            span.started_at = until;
        }
    }
    days.into_iter()
        .map(|(date, spans)| {
            // Pieces of one browser session are one app for switches and stretches.
            let mut apps: Vec<(&str, i64, i64)> = Vec::with_capacity(spans.len());
            for s in &spans {
                match apps.last_mut() {
                    Some(last) if last.0 == s.app && last.2 == s.started_at => last.2 = s.ended_at,
                    _ => apps.push((&s.app, s.started_at, s.ended_at)),
                }
            }
            UsageDay {
                date: date.to_string(),
                total_seconds: spans.iter().map(|s| s.ended_at - s.started_at).sum::<i64>() / 1000,
                parts: parts(&spans),
                switches: switches(&apps),
                longest: longest(&apps),
            }
        })
        .collect()
}

impl UsageService {
    /// Every stretch inside `[from, to)` in order, clipped, the one in progress included.
    pub async fn spans(&self, from: i64, to: i64) -> Result<Vec<UsageSpan>> {
        check_range(from, to)?;
        let _gate = self.gate.lock().await;
        let (mut rec, chosen) = self
            .db
            .read(move |c| Ok((read_recorded(c, from, to)?, app_categories(c)?)))
            .await?;
        let (live, waiting) = self.unsaved_now();
        rec.add_unsaved(waiting.iter().chain(live.iter()), &chosen, from, to);
        Ok(cut(&rec))
    }

    /// Each local day inside `[from, to)` with something recorded, oldest first.
    pub async fn days(&self, from: i64, to: i64) -> Result<Vec<UsageDay>> {
        Ok(by_day(self.clock.tz(), self.spans(from, to).await?))
    }

    /// Put an app in another category, for the past too. Choosing the one Pluto would give it
    /// forgets the choice.
    pub async fn set_app_category(&self, app: &str, category: &str) -> Result<()> {
        check_category(category)?;
        let app = clean_name("app", app)?;
        let (category, now) = (category.to_owned(), self.clock.now_ms());
        self.db
            .write(move |tx| {
                let mut chosen = app_categories(tx)?;
                if category == category_for(&app) {
                    chosen.remove(&app);
                } else {
                    chosen.insert(app, category);
                }
                let value = serde_json::to_string(&chosen).unwrap_or_else(|_| "{}".into());
                tx.execute(
                    "INSERT INTO user_preferences (key, value, updated_at) VALUES (?1, ?2, ?3)
                     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                    params![APP_CATEGORIES_PREF, value, now],
                )?;
                Ok(((), vec![Event::UsageUpdated { at: now }]))
            })
            .await
    }
}
