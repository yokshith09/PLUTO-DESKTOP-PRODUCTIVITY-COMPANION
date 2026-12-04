//! Game mode (P5b item 11): while another app fills a screen (a game, a film, a presentation),
//! reminder notifications wait and arrive together when it ends, so nothing pops over the game.
//! The pet already steps aside then (`pet.hide_fullscreen`). Pref `ui.game_mode`, on by default.
//! Exclusive full-screen games can't be drawn over by anything; borderless ones are what this helps.

use std::sync::Mutex;

use pluto_core::reminders::Reminder;

pub const PREF: &str = "ui.game_mode";

/// The setting: on unless switched off.
pub fn enabled(raw: Option<&serde_json::Value>) -> bool {
    raw.and_then(serde_json::Value::as_bool).unwrap_or(true)
}

#[derive(Default)]
struct State {
    active: bool,
    held: Vec<Reminder>,
}

#[derive(Default)]
pub struct GameMode(Mutex<State>);

impl GameMode {
    fn lock(&self) -> std::sync::MutexGuard<'_, State> {
        self.0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
    /// A reminder is due: kept for later (`true`) while game mode is on, else shown now.
    pub fn hold(&self, reminder: &Reminder) -> bool {
        let mut s = self.lock();
        if s.active {
            s.held.push(reminder.clone());
        }
        s.active
    }
    /// Game mode starts or ends; when it ends, the reminders that waited come back.
    pub fn set_active(&self, on: bool) -> Vec<Reminder> {
        let mut s = self.lock();
        s.active = on;
        if on {
            Vec::new()
        } else {
            std::mem::take(&mut s.held)
        }
    }
}

/// What the pet says when the screen is free again.
pub fn welcome_back(waited: usize) -> String {
    match waited {
        1 => "1 reminder waited for you".to_owned(),
        n => format!("{n} reminders waited for you"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn r(title: &str) -> Reminder {
        Reminder {
            id: "r1".into(),
            title: title.to_owned(),
            remind_at: 0,
            note_id: None,
            fired_at: None,
            done_at: None,
            created_at: 0,
            starred: false,
            task_id: None,
            lead_min: 0,
            sound: false,
        }
    }

    #[test]
    fn reminders_wait_while_playing_and_come_back_after() {
        let g = GameMode::default();
        assert!(!g.hold(&r("before")));
        assert!(g.set_active(true).is_empty());
        assert!(g.hold(&r("a")));
        assert!(g.hold(&r("b")));
        let back = g.set_active(false);
        assert_eq!(
            back.iter().map(|x| x.title.as_str()).collect::<Vec<_>>(),
            ["a", "b"]
        );
        assert!(g.set_active(false).is_empty());
        assert!(!g.hold(&r("after")));
    }

    #[test]
    fn on_by_default_and_says_how_many() {
        assert!(enabled(None));
        assert!(!enabled(Some(&serde_json::json!(false))));
        assert_eq!(welcome_back(1), "1 reminder waited for you");
        assert_eq!(welcome_back(3), "3 reminders waited for you");
    }
}
