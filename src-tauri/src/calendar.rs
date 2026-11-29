//! Calendar from a secret iCal link (P5 item 3, FR-74), the network half: download each saved
//! feed (https only, at most 5 MB, cached for 10 minutes) and read it with `pluto_core::ical`.
//! Feeds are read from the stored setting, never taken from the page. Read-only.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use pluto_core::error::{AppError, Result};
use pluto_core::ical::{self, CalendarProblem, CalendarView, FEEDS_PREF, MAX_BYTES};
use pluto_core::settings_service::SettingsService;
use tauri::State;

const FRESH: Duration = Duration::from_secs(10 * 60);

#[derive(Default)]
pub struct CalendarCache(Mutex<HashMap<String, (Instant, String)>>);

fn client() -> Result<reqwest::Client> {
    let _ = rustls::crypto::ring::default_provider().install_default();
    reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .user_agent(concat!("Pluto/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|_| AppError::internal("Pluto couldn't start its web connection."))
}

/// Download one calendar file, with plain-language errors.
async fn download(client: &reqwest::Client, url: &str) -> std::result::Result<String, String> {
    let res = client.get(url).send().await.map_err(|e| {
        if e.is_timeout() {
            "The calendar took too long to answer.".to_owned()
        } else {
            "Couldn't reach the calendar. Check your internet connection.".to_owned()
        }
    })?;
    match res.status().as_u16() {
        200 => {}
        401 | 403 | 404 => return Err("The calendar link doesn't work any more. Copy a fresh secret iCal link from your calendar's settings.".to_owned()),
        s => return Err(format!("The calendar answered with an error ({s}).")),
    }
    if res.content_length().is_some_and(|n| n as usize > MAX_BYTES) {
        return Err("This calendar is too big to read (over 5 MB).".to_owned());
    }
    let bytes = res
        .bytes()
        .await
        .map_err(|_| "The download was cut off.".to_owned())?;
    if bytes.len() > MAX_BYTES {
        return Err("This calendar is too big to read (over 5 MB).".to_owned());
    }
    let text = String::from_utf8_lossy(&bytes).into_owned();
    if !ical::looks_like_calendar(&text) {
        return Err("That link doesn't give a calendar. Use the secret address in iCal format (it ends in .ics).".to_owned());
    }
    Ok(text)
}

async fn cached(
    cache: &CalendarCache,
    client: &reqwest::Client,
    url: &str,
    fresh: bool,
) -> std::result::Result<String, String> {
    if !fresh {
        if let Some((at, text)) = cache.0.lock().ok().and_then(|c| c.get(url).cloned()) {
            if at.elapsed() < FRESH {
                return Ok(text);
            }
        }
    }
    let text = download(client, url).await?;
    if let Ok(mut c) = cache.0.lock() {
        c.insert(url.to_owned(), (Instant::now(), text.clone()));
    }
    Ok(text)
}

/// Events from every saved calendar between `from` and `to` (ms since 1970).
#[tauri::command]
pub async fn calendar_events(
    from: i64,
    to: i64,
    refresh: Option<bool>,
    settings: State<'_, Arc<SettingsService>>,
    cache: State<'_, CalendarCache>,
) -> Result<CalendarView> {
    if to <= from || to - from > 400 * 86_400_000 {
        return Err(AppError::validation(
            "to",
            "Ask for at most about a year of events.",
        ));
    }
    let feeds = ical::parse_feeds(settings.get_pref(FEEDS_PREF).await?.as_ref());
    let mut view = CalendarView::default();
    if feeds.is_empty() {
        return Ok(view);
    }
    let client = client()?;
    let local = ical::local_tz();
    for feed in feeds {
        match cached(&cache, &client, &feed.url, refresh.unwrap_or(false)).await {
            Ok(text) => view
                .events
                .extend(ical::events_between(&text, &feed.name, from, to, local)),
            Err(message) => view.problems.push(CalendarProblem {
                calendar: feed.name,
                message,
            }),
        }
    }
    view.events.sort_by_key(|e| e.start);
    Ok(view)
}

/// Check a link before it is saved: how many events it has in the next 30 days.
#[tauri::command]
pub async fn calendar_check(url: String) -> Result<usize> {
    let url = ical::normalize_url(&url).ok_or_else(|| {
        AppError::validation(
            "url",
            "Use the calendar's secret address; it starts with https:// or webcal://.",
        )
    })?;
    let text = download(&client()?, &url)
        .await
        .map_err(|m| AppError::validation("url", m))?;
    let now = chrono::Utc::now().timestamp_millis();
    Ok(ical::events_between(&text, "check", now, now + 30 * 86_400_000, ical::local_tz()).len())
}
