//! Automatic updates, the rules (FR-36). The network half is the shell's `updates.rs`.
//!
//! * Pluto looks once a day while it is open, and when you press "Check now".
//! * A look that failed (offline, GitHub down) is tried again a few hours later, quietly.
//! * Only a newer version counts as an update; the same or an older one never does.

use semver::Version;
use serde::{Deserialize, Serialize};
use serde_json::Value;

const HOUR_MS: i64 = 60 * 60 * 1000;
/// Once a day.
pub const EVERY_MS: i64 = 24 * HOUR_MS;
/// After a look that failed.
pub const RETRY_MS: i64 = 4 * HOUR_MS;
/// The longest release text shown in Settings.
pub const NOTES_MAX: usize = 600;

/// The preference the shell keeps [`Checks`] in.
pub const PREF: &str = "updates.checks";

/// What Pluto remembers between runs about its own checks.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Checks {
    /// When GitHub last answered.
    pub answered_at: Option<i64>,
    /// When Pluto last asked, answered or not.
    pub asked_at: Option<i64>,
    /// The newer version it found, until it is installed.
    pub found: Option<String>,
}

impl Checks {
    /// Read from the stored preference; anything odd counts as "never checked".
    pub fn read(stored: Option<Value>) -> Self {
        stored
            .and_then(|v| serde_json::from_value(v).ok())
            .unwrap_or_default()
    }

    /// Whether it is time to look. `since_start` is true for the first look after Pluto started:
    /// a version found earlier and not installed yet is looked up again then, so the "ready"
    /// message isn't lost by closing Pluto.
    pub fn due(&self, now: i64, current: &str, since_start: bool) -> bool {
        if since_start && self.found.as_deref().is_some_and(|v| is_newer(v, current)) {
            return true;
        }
        let Some(asked) = self.asked_at else {
            return true;
        };
        let failed = self.answered_at != Some(asked);
        let wait = if failed { RETRY_MS } else { EVERY_MS };
        // A clock that was set back must not stop the checks for months.
        now < asked || now - asked >= wait
    }

    /// Note a look at `now`. `answer` is `None` if it failed, else the newer version, if any.
    pub fn record(&mut self, now: i64, answer: Option<Option<String>>) {
        self.asked_at = Some(now);
        if let Some(found) = answer {
            self.answered_at = Some(now);
            self.found = found;
        }
    }
}

/// Whether version `a` is newer than `b`. Anything that is not a version is not newer.
pub fn is_newer(a: &str, b: &str) -> bool {
    let read = |s: &str| Version::parse(s.trim().trim_start_matches('v')).ok();
    matches!((read(a), read(b)), (Some(a), Some(b)) if a.cmp_precedence(&b).is_gt())
}

/// Where Pluto is with an update.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "lowercase")]
pub enum UpdatePhase {
    /// This build has no update key: nothing is asked, ever.
    Off,
    /// Installed from the Microsoft Store, which does the updating.
    Store,
    /// Nothing newer is known.
    Idle,
    Checking,
    /// There is a newer version, not downloaded.
    Available,
    Downloading,
    /// Downloaded and checked; a restart installs it.
    Ready,
    Installing,
}

/// What Settings and the pet show.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct UpdateStatus {
    pub phase: UpdatePhase,
    /// The version that is running.
    pub current: String,
    /// The newer version, from `Available` on.
    pub version: Option<String>,
    /// What the release says about itself, plain text.
    pub notes: Option<String>,
    /// While downloading, if the size is known.
    pub percent: Option<u8>,
    /// When GitHub last answered.
    #[cfg_attr(feature = "ts", ts(type = "number | null"))]
    pub checked_at: Option<i64>,
    /// The last thing that went wrong, in words for Settings. Never shown anywhere else.
    pub error: Option<String>,
}

impl UpdateStatus {
    pub fn new(phase: UpdatePhase, current: &str) -> Self {
        Self {
            phase,
            current: current.to_owned(),
            version: None,
            notes: None,
            percent: None,
            checked_at: None,
            error: None,
        }
    }
}

/// The release text as shown: trimmed, no control characters, at most [`NOTES_MAX`] characters.
pub fn clean_notes(text: &str) -> Option<String> {
    let text: String = text
        .chars()
        .filter(|c| *c == '\n' || !c.is_control())
        .collect();
    let text = text.trim();
    if text.is_empty() {
        return None;
    }
    if text.chars().count() <= NOTES_MAX {
        return Some(text.to_owned());
    }
    let cut: String = text.chars().take(NOTES_MAX).collect();
    Some(format!("{}…", cut.trim_end()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::clock::{Clock, FakeClock};
    use chrono_tz::Tz;
    use serde_json::json;

    const T0: i64 = 1_760_000_000_000;

    #[test]
    fn only_a_higher_version_is_newer() {
        for (a, b) in [
            ("0.8.0", "0.7.4"),
            ("0.7.10", "0.7.9"),
            ("1.0.0", "0.99.99"),
            ("v0.8.0", "0.7.4"),
            ("0.8.0", "0.8.0-beta.1"),
        ] {
            assert!(is_newer(a, b), "{a} > {b}");
            assert!(!is_newer(b, a), "{b} < {a}");
        }
        for (a, b) in [
            ("0.7.4", "0.7.4"),
            ("0.7.4+build9", "0.7.4"),
            ("", "0.7.4"),
            ("newest", "0.7.4"),
            ("0.8", "0.7.4"),
        ] {
            assert!(!is_newer(a, b), "{a:?}");
        }
    }

    #[test]
    fn it_looks_once_a_day_and_not_more() {
        let clock = FakeClock::new(T0, Tz::UTC);
        let mut checks = Checks::default();
        let mut looked = 0;
        // Three days of asking every hour, as the shell does.
        for _ in 0..72 {
            if checks.due(clock.now_ms(), "0.8.0", false) {
                looked += 1;
                checks.record(clock.now_ms(), Some(None));
            }
            clock.advance_ms(HOUR_MS);
        }
        assert_eq!(looked, 3);
    }

    #[test]
    fn a_failed_look_is_tried_again_after_four_hours() {
        let clock = FakeClock::new(T0, Tz::UTC);
        let mut checks = Checks::default();
        checks.record(T0, Some(None));
        clock.advance_ms(EVERY_MS);
        assert!(checks.due(clock.now_ms(), "0.8.0", false));
        checks.record(clock.now_ms(), None);
        assert_eq!(checks.answered_at, Some(T0), "a failure is not an answer");
        clock.advance_ms(RETRY_MS - 1);
        assert!(!checks.due(clock.now_ms(), "0.8.0", false));
        clock.advance_ms(1);
        assert!(checks.due(clock.now_ms(), "0.8.0", false));
    }

    #[test]
    fn a_clock_set_back_does_not_stop_the_checks() {
        let mut checks = Checks::default();
        checks.record(T0, Some(None));
        assert!(checks.due(T0 - 400 * EVERY_MS, "0.8.0", false));
    }

    #[test]
    fn a_version_found_earlier_is_looked_up_at_the_next_start_until_installed() {
        let mut checks = Checks::default();
        checks.record(T0, Some(Some("0.8.1".into())));
        let soon = T0 + 60_000;
        assert!(checks.due(soon, "0.8.0", true));
        assert!(!checks.due(soon, "0.8.0", false), "not every hour");
        assert!(!checks.due(soon, "0.8.1", true), "installed meanwhile");
    }

    #[test]
    fn what_is_remembered_survives_a_restart_and_nonsense_is_ignored() {
        let mut checks = Checks::default();
        checks.record(T0, Some(Some("0.8.1".into())));
        let stored = serde_json::to_value(&checks).unwrap();
        assert_eq!(Checks::read(Some(stored)), checks);
        assert_eq!(Checks::read(Some(json!("oops"))), Checks::default());
        assert_eq!(Checks::read(None), Checks::default());
    }

    #[test]
    fn release_text_is_short_and_plain() {
        assert_eq!(clean_notes(" \n "), None);
        assert_eq!(clean_notes("Hi\u{7}\nthere ").unwrap(), "Hi\nthere");
        let long = clean_notes(&"é".repeat(NOTES_MAX + 50)).unwrap();
        assert_eq!(long.chars().count(), NOTES_MAX + 1);
    }
}
