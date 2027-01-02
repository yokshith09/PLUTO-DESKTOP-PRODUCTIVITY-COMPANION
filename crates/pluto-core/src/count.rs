//! The anonymous user count, app side (MASTER_PLAN PW "Revised plan", A1 and A3).
//!
//! What the app sends, and only this: a random install number (made here on first run, linked to
//! nothing), the OS name and Pluto's version. On first open it says hello and gets a token back;
//! after that it pings once per day (UTC, the server's day) while Pluto is open, and once more on a day
//! somebody used it: opened the dashboard or picked up the pet. Being open alone proves little, since
//! Pluto can start with the computer. The server learns "open today" and "used today", nothing else:
//! not when, how often or for what (website/privacy.html, "The one thing we keep"). The Windows
//! uninstaller says once that Pluto was removed; dragging it to the Mac's bin can't.
//!
//! This module is the pure rule plus the small file it keeps (`count.json` beside the database,
//! deliberately not in the database: a backup restored on another computer must not carry the
//! install number with it). The network request itself lives in the Tauri shell; core stays
//! network-free.

use std::fs;
use std::path::Path;

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

/// The file, in the app's data folder.
pub const FILE: &str = "count.json";

/// What the app remembers between runs.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CountState {
    /// Random (UUID v4), made once on this computer.
    pub install_id: String,
    /// From the server's hello reply; `None` until hello has worked.
    #[serde(default)]
    pub token: Option<String>,
    /// The last UTC day the server counted this install (hello or ping).
    #[serde(default)]
    pub last_day: Option<NaiveDate>,
    /// The last UTC day the server was told somebody used Pluto.
    #[serde(default)]
    pub last_used_day: Option<NaiveDate>,
}

impl CountState {
    pub fn new() -> Self {
        Self {
            install_id: uuid::Uuid::new_v4().to_string(),
            token: None,
            last_day: None,
            last_used_day: None,
        }
    }
}

impl Default for CountState {
    fn default() -> Self {
        Self::new()
    }
}

/// What to send now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    /// First open (or the server forgot this install): register it.
    Hello,
    /// Already registered, not yet counted today.
    Ping,
    /// Counted as open today; somebody has used it since.
    PingUsed,
    /// The Windows uninstaller is removing Pluto.
    Removed,
    /// Counted today already.
    Nothing,
}

/// The rule: hello until there is a token, then one ping per UTC day, and one more on a day somebody
/// used it. Kept apart on purpose: a server that doesn't know "used" yet still counts "open".
pub fn next_action(state: &CountState, today: NaiveDate, used_today: bool) -> Action {
    let told = |day: Option<NaiveDate>| day.is_some_and(|d| d >= today);
    if state.token.is_none() {
        Action::Hello
    } else if !told(state.last_day) {
        Action::Ping
    } else if used_today && !told(state.last_used_day) {
        Action::PingUsed
    } else {
        Action::Nothing
    }
}

/// The JSON body for what is sent: exactly the fields the server accepts
/// (`server/src/api.ts`, `parseBody`), nothing more.
pub fn body(state: &CountState, action: Action, os: &str, version: &str) -> Option<String> {
    let mut o = serde_json::Map::new();
    o.insert("install_id".into(), state.install_id.clone().into());
    o.insert("os".into(), os.into());
    o.insert("version".into(), version.into());
    match action {
        Action::Hello => {}
        Action::Ping | Action::Removed => {
            o.insert("token".into(), state.token.clone()?.into());
        }
        Action::PingUsed => {
            o.insert("token".into(), state.token.clone()?.into());
            o.insert("used".into(), true.into());
        }
        Action::Nothing => return None,
    }
    Some(serde_json::Value::Object(o).to_string())
}

/// The server's answer, reduced to what the app does next.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Reply {
    /// Hello worked: keep this token.
    Registered(String),
    /// Ping worked.
    Counted,
    /// The ping that says "used" worked.
    CountedUsed,
    /// The server knows it was removed.
    CountedRemoved,
    /// The server doesn't know this install or its token any more (for example its keys were
    /// changed): forget the token and say hello again next time.
    Forgotten,
    /// Anything else (offline, rate-limited, server error): try again later, change nothing.
    TryLater,
}

/// Reads the server's status and body for the request that was sent.
pub fn read_reply(action: Action, status: u16, body: &str) -> Reply {
    match (action, status) {
        (Action::Hello, 200) => serde_json::from_str::<serde_json::Value>(body)
            .ok()
            .and_then(|v| v.get("token")?.as_str().map(str::to_owned))
            .filter(|t| t.len() == 64 && t.bytes().all(|b| b.is_ascii_hexdigit()))
            .map_or(Reply::TryLater, Reply::Registered),
        (Action::Ping, 200..=204) => Reply::Counted,
        (Action::PingUsed, 200..=204) => Reply::CountedUsed,
        (Action::Removed, 200..=204) => Reply::CountedRemoved,
        (Action::Ping | Action::PingUsed, 403 | 409) => Reply::Forgotten,
        _ => Reply::TryLater,
    }
}

/// Applies a reply to the state. Returns whether anything changed (and must be saved).
pub fn apply(state: &mut CountState, reply: &Reply, today: NaiveDate) -> bool {
    match reply {
        Reply::Registered(token) => {
            state.token = Some(token.clone());
            state.last_day = Some(today);
            true
        }
        Reply::Counted => {
            state.last_day = Some(today);
            true
        }
        Reply::CountedUsed => {
            state.last_used_day = Some(today);
            true
        }
        // The file stays when somebody keeps their data. Installed again the same day, Pluto must
        // say "open" at once, or it would stay "removed" until tomorrow.
        Reply::CountedRemoved => {
            state.last_day = None;
            state.last_used_day = None;
            true
        }
        Reply::Forgotten => {
            state.token = None;
            true
        }
        Reply::TryLater => false,
    }
}

/// Loads the state, or makes a new install number if the file is missing or unreadable.
/// Returns the state and whether it is new (so it gets saved before anything is sent).
pub fn load(dir: &Path) -> (CountState, bool) {
    let parsed = fs::read_to_string(dir.join(FILE))
        .ok()
        .and_then(|s| serde_json::from_str::<CountState>(&s).ok())
        .filter(|s| uuid::Uuid::parse_str(&s.install_id).is_ok_and(|u| u.get_version_num() == 4));
    match parsed {
        Some(state) => (state, false),
        None => (CountState::new(), true),
    }
}

/// Saves the state (write to a temporary file, then rename, so a crash never leaves half a file).
pub fn save(dir: &Path, state: &CountState) -> std::io::Result<()> {
    let tmp = dir.join(format!("{FILE}.tmp"));
    fs::write(
        &tmp,
        serde_json::to_vec_pretty(state).map_err(std::io::Error::other)?,
    )?;
    fs::rename(tmp, dir.join(FILE))
}

/// The OS name the server accepts.
pub fn os_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(s: &str) -> NaiveDate {
        s.parse().unwrap()
    }
    const TOKEN: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    #[test]
    fn hello_first_then_one_ping_a_day() {
        let mut s = CountState::new();
        let today = day("2026-12-01");
        assert_eq!(next_action(&s, today, false), Action::Hello);
        let reply = read_reply(Action::Hello, 200, &format!(r#"{{"token":"{TOKEN}"}}"#));
        assert!(apply(&mut s, &reply, today));
        assert_eq!(
            next_action(&s, today, false),
            Action::Nothing,
            "hello counts as today"
        );
        let tomorrow = day("2026-12-02");
        assert_eq!(next_action(&s, tomorrow, false), Action::Ping);
        assert!(apply(&mut s, &read_reply(Action::Ping, 204, ""), tomorrow));
        assert_eq!(next_action(&s, tomorrow, false), Action::Nothing);
        // Offline for a week: one ping when back, not seven.
        assert_eq!(next_action(&s, day("2026-12-09"), false), Action::Ping);
    }

    #[test]
    fn a_day_somebody_used_it_gets_one_more_message_and_a_quiet_day_does_not() {
        let mut s = CountState {
            token: Some(TOKEN.into()),
            ..CountState::new()
        };
        let today = day("2027-01-05");
        // Open comes first, whatever happened; then used, once.
        assert_eq!(next_action(&s, today, true), Action::Ping);
        apply(&mut s, &read_reply(Action::Ping, 204, ""), today);
        assert_eq!(next_action(&s, today, false), Action::Nothing);
        assert_eq!(next_action(&s, today, true), Action::PingUsed);
        // A server that doesn't know "used" yet refuses it; "open" stays counted.
        assert!(!apply(
            &mut s,
            &read_reply(Action::PingUsed, 400, ""),
            today
        ));
        assert_eq!(s.last_day, Some(today));
        apply(&mut s, &read_reply(Action::PingUsed, 204, ""), today);
        assert_eq!(next_action(&s, today, true), Action::Nothing);
        assert_eq!(
            next_action(&s, day("2027-01-06"), false),
            Action::Ping,
            "a new day starts over"
        );
        let sent: serde_json::Value =
            serde_json::from_str(&body(&s, Action::PingUsed, "windows", "0.8.0").unwrap()).unwrap();
        assert_eq!(sent["used"], true);
        assert_eq!(sent.as_object().unwrap().len(), 5);
    }

    #[test]
    fn removed_is_said_with_the_same_fields_and_a_new_install_counts_at_once() {
        let today = day("2027-01-05");
        let mut s = CountState {
            token: Some(TOKEN.into()),
            last_day: Some(today),
            last_used_day: Some(today),
            ..CountState::new()
        };
        let sent: serde_json::Value =
            serde_json::from_str(&body(&s, Action::Removed, "windows", "0.8.0").unwrap()).unwrap();
        assert_eq!(sent.as_object().unwrap().len(), 4);
        assert!(!apply(&mut s, &read_reply(Action::Removed, 404, ""), today));
        assert!(apply(&mut s, &read_reply(Action::Removed, 204, ""), today));
        assert_eq!(next_action(&s, today, false), Action::Ping);
        // Never said hello: there is nothing to take back.
        assert_eq!(
            body(&CountState::new(), Action::Removed, "windows", "0.8.0"),
            None
        );
    }

    #[test]
    fn the_body_has_only_what_the_server_accepts() {
        let mut s = CountState::new();
        let hello: serde_json::Value =
            serde_json::from_str(&body(&s, Action::Hello, "windows", "0.6.0").unwrap()).unwrap();
        let mut keys: Vec<_> = hello.as_object().unwrap().keys().cloned().collect();
        keys.sort();
        assert_eq!(keys, ["install_id", "os", "version"]);
        assert_eq!(
            body(&s, Action::Ping, "windows", "0.6.0"),
            None,
            "no ping without a token"
        );
        s.token = Some(TOKEN.into());
        let ping: serde_json::Value =
            serde_json::from_str(&body(&s, Action::Ping, "macos", "0.6.0").unwrap()).unwrap();
        assert_eq!(ping["token"], TOKEN);
        assert_eq!(ping.as_object().unwrap().len(), 4);
        assert_eq!(body(&s, Action::Nothing, "macos", "0.6.0"), None);
    }

    #[test]
    fn replies_the_app_cannot_use_change_nothing() {
        let mut s = CountState::new();
        let before = s.clone();
        for (action, status, text) in [
            (Action::Hello, 200, "not json"),
            (Action::Hello, 200, r#"{"token":"short"}"#),
            (Action::Hello, 429, ""),
            (Action::Hello, 503, r#"{"error":"Not set up."}"#),
            (Action::Ping, 500, ""),
            (Action::Ping, 400, ""),
        ] {
            let reply = read_reply(action, status, text);
            assert_eq!(reply, Reply::TryLater, "{action:?} {status} {text}");
            assert!(!apply(&mut s, &reply, day("2026-12-01")));
        }
        assert_eq!(s, before);
    }

    #[test]
    fn a_forgotten_install_says_hello_again_with_the_same_number() {
        let mut s = CountState {
            token: Some(TOKEN.into()),
            last_day: Some(day("2026-11-30")),
            ..CountState::new()
        };
        let id = s.install_id.clone();
        for status in [403, 409] {
            s.token = Some(TOKEN.into());
            assert_eq!(read_reply(Action::Ping, status, ""), Reply::Forgotten);
            apply(&mut s, &Reply::Forgotten, day("2026-12-01"));
            assert_eq!(next_action(&s, day("2026-12-01"), false), Action::Hello);
        }
        assert_eq!(s.install_id, id);
    }

    #[test]
    fn the_install_number_is_kept_and_a_broken_file_starts_over() {
        let dir = tempfile::tempdir().unwrap();
        let (first, new) = load(dir.path());
        assert!(new);
        assert!(
            uuid::Uuid::parse_str(&first.install_id)
                .unwrap()
                .get_version_num()
                == 4
        );
        save(dir.path(), &first).unwrap();
        let (again, new) = load(dir.path());
        assert!(!new);
        assert_eq!(again, first);
        fs::write(dir.path().join(FILE), "{ broken").unwrap();
        assert!(load(dir.path()).1);
        fs::write(dir.path().join(FILE), r#"{"install_id":"not-a-uuid"}"#).unwrap();
        assert!(load(dir.path()).1);
    }

    #[test]
    fn os_name_is_one_the_server_accepts() {
        assert!(["windows", "macos", "linux"].contains(&os_name()));
    }
}
