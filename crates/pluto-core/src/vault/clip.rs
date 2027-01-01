//! A copied value stays on the clipboard for half a minute, and is taken off only if it is still
//! there: whatever the person copied since is never touched.

use std::sync::{Arc, Mutex, MutexGuard};

use super::Secret;
use crate::clock::Clock;
use crate::error::Result;

pub const HOLD_MS: i64 = 30_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Cleared {
    Yes,
    /// Something else is there now.
    NotOurs,
    /// Another program holds the clipboard: try again.
    Busy,
}

/// The computer's clipboard, for secrets.
pub trait SecretClipboard: Send + Sync {
    /// Put the text there, marked so that clipboard history and the cloud clipboard skip it.
    /// Must fail, with nothing copied, if it can't be marked.
    fn put(&self, text: &str) -> Result<()>;
    /// Empty the clipboard if it holds exactly this text.
    fn clear_if(&self, text: &str) -> Cleared;
}

struct Held {
    value: Secret,
    since: i64,
}

pub struct ClipGuard {
    clip: Arc<dyn SecretClipboard>,
    clock: Arc<dyn Clock>,
    held: Mutex<Option<Held>>,
}

impl ClipGuard {
    pub fn new(clip: Arc<dyn SecretClipboard>, clock: Arc<dyn Clock>) -> Self {
        Self {
            clip,
            clock,
            held: Mutex::new(None),
        }
    }

    fn held(&self) -> MutexGuard<'_, Option<Held>> {
        self.held.lock().unwrap_or_else(|p| p.into_inner())
    }

    /// Copy a value. A second copy starts the half minute again, for the new value.
    pub fn copy(&self, value: Secret) -> Result<()> {
        let mut held = self.held();
        self.clip.put(value.expose())?;
        *held = Some(Held {
            value,
            since: self.clock.now_ms(),
        });
        Ok(())
    }

    /// Call every second or so. `true`: nothing is left to clear.
    pub fn tick(&self) -> bool {
        let mut held = self.held();
        let Some(h) = &*held else { return true };
        let age = self.clock.now_ms() - h.since;
        // A clock turned back must not keep it there longer.
        if (0..HOLD_MS).contains(&age) {
            return false;
        }
        if self.clip.clear_if(h.value.expose()) == Cleared::Busy {
            return false;
        }
        *held = None;
        true
    }

    /// The vault locked, or Pluto is closing.
    pub fn clear_now(&self) {
        let mut held = self.held();
        if let Some(h) = &mut *held {
            if self.clip.clear_if(h.value.expose()) == Cleared::Busy {
                h.since = i64::MIN / 2; // overdue: the next tick tries again
            } else {
                *held = None;
            }
        }
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use chrono_tz::Tz;

    use super::*;
    use crate::clock::FakeClock;
    use crate::error::AppError;

    #[derive(Default)]
    pub(crate) struct FakeClip {
        pub text: Mutex<Option<String>>,
        pub busy: Mutex<bool>,
        pub refuse: Mutex<bool>,
    }
    impl SecretClipboard for FakeClip {
        fn put(&self, text: &str) -> Result<()> {
            if *self.refuse.lock().unwrap() {
                return Err(AppError::conflict("The clipboard is in use."));
            }
            *self.text.lock().unwrap() = Some(text.into());
            Ok(())
        }
        fn clear_if(&self, text: &str) -> Cleared {
            if *self.busy.lock().unwrap() {
                return Cleared::Busy;
            }
            let mut now = self.text.lock().unwrap();
            if now.as_deref() != Some(text) {
                return Cleared::NotOurs;
            }
            *now = None;
            Cleared::Yes
        }
    }
    fn guard() -> (Arc<FakeClip>, Arc<FakeClock>, ClipGuard) {
        let clip = Arc::new(FakeClip::default());
        let clock = Arc::new(FakeClock::new(1_000_000, Tz::UTC));
        let guard = ClipGuard::new(clip.clone(), clock.clone());
        (clip, clock, guard)
    }
    fn secret(s: &str) -> Secret {
        Secret::new(s.into())
    }

    #[test]
    fn a_copy_is_cleared_after_half_a_minute_and_a_new_copy_starts_again() {
        let (clip, clock, guard) = guard();
        guard.copy(secret("one")).unwrap();
        clock.advance_ms(HOLD_MS - 1);
        assert!(!guard.tick());
        guard.copy(secret("two")).unwrap();
        clock.advance_ms(HOLD_MS - 1);
        assert!(!guard.tick());
        assert_eq!(clip.text.lock().unwrap().as_deref(), Some("two"));
        clock.advance_ms(1);
        assert!(guard.tick());
        assert_eq!(*clip.text.lock().unwrap(), None);
    }

    #[test]
    fn something_copied_since_is_left_alone() {
        let (clip, clock, guard) = guard();
        guard.copy(secret("one")).unwrap();
        *clip.text.lock().unwrap() = Some("a shopping list".into());
        clock.advance_ms(HOLD_MS);
        assert!(guard.tick());
        guard.clear_now();
        assert_eq!(
            clip.text.lock().unwrap().as_deref(),
            Some("a shopping list")
        );
    }

    #[test]
    fn a_busy_clipboard_is_tried_again_and_a_clock_turned_back_clears_at_once() {
        let (clip, clock, guard) = guard();
        guard.copy(secret("one")).unwrap();
        *clip.busy.lock().unwrap() = true;
        guard.clear_now();
        assert!(!guard.tick());
        *clip.busy.lock().unwrap() = false;
        assert!(guard.tick());
        assert_eq!(*clip.text.lock().unwrap(), None);
        guard.copy(secret("two")).unwrap();
        clock.advance_ms(-5_000);
        assert!(guard.tick());
        assert_eq!(*clip.text.lock().unwrap(), None);
    }

    #[test]
    fn locking_clears_at_once_and_a_failed_copy_holds_nothing() {
        let (clip, _clock, guard) = guard();
        guard.copy(secret("one")).unwrap();
        guard.clear_now();
        assert_eq!(*clip.text.lock().unwrap(), None);
        *clip.refuse.lock().unwrap() = true;
        assert!(guard.copy(secret("two")).is_err());
        assert!(guard.tick());
    }
}
