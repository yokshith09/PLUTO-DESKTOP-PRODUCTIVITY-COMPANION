//! Keep awake (P5b item 12): the computer doesn't sleep and the screen doesn't dim, for a while or
//! until turned off, from the pet's right-click menu. Never saved: a restart always starts with it
//! off, so a forgotten keep-awake can't drain a battery for days.

use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use crate::pet::Entry;

/// The choices in the menu: id, label, minutes (`None`: until turned off).
pub const CHOICES: [(&str, &str, Option<u64>); 4] = [
    ("awake:30", "30 minutes", Some(30)),
    ("awake:60", "1 hour", Some(60)),
    ("awake:120", "2 hours", Some(120)),
    ("awake:on", "Until I turn it off", None),
];
pub const OFF: &str = "awake:off";

struct Session {
    stop: Sender<()>,
    id: &'static str,
    until: Option<Instant>,
}

#[derive(Default)]
pub struct KeepAwake(Mutex<Option<Session>>);

impl KeepAwake {
    fn lock(&self) -> std::sync::MutexGuard<'_, Option<Session>> {
        self.0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
    /// The running choice, if it hasn't run out.
    pub fn current(&self) -> Option<&'static str> {
        let g = self.lock();
        g.as_ref()
            .filter(|s| s.until.is_none_or(|u| u > Instant::now()))
            .map(|s| s.id)
    }
    pub fn stop(&self) {
        if let Some(s) = self.lock().take() {
            let _ = s.stop.send(());
        }
    }
    /// Start (or switch to) a choice; the OS hold lives on its own thread until it ends.
    pub fn start(&self, id: &'static str, minutes: Option<u64>) {
        self.stop();
        let (tx, rx) = channel::<()>();
        let until = minutes.map(|m| Instant::now() + Duration::from_secs(m * 60));
        std::thread::spawn(move || {
            let hold = Hold::begin();
            loop {
                let wait = until.map_or(Duration::from_secs(3600), |u| {
                    u.saturating_duration_since(Instant::now())
                });
                match rx.recv_timeout(wait) {
                    Err(RecvTimeoutError::Timeout) if until.is_none() => continue,
                    _ => break,
                }
            }
            drop(hold);
        });
        *self.lock() = Some(Session {
            stop: tx,
            id,
            until,
        });
    }
}

/// The pet menu's "Keep awake" submenu, with the running choice ticked.
pub fn menu(current: Option<&str>) -> Entry {
    let mut items: Vec<Entry> = CHOICES
        .iter()
        .map(|(id, label, _)| Entry::Check(id, label, current == Some(*id)))
        .collect();
    items.push(Entry::Check(OFF, "Off", current.is_none()));
    Entry::Sub("Keep awake", items)
}

/// A menu click; returns whether it was one of ours.
pub fn on_menu(state: &KeepAwake, id: &str) -> bool {
    if id == OFF {
        state.stop();
        return true;
    }
    match CHOICES.iter().find(|(i, ..)| *i == id) {
        Some((i, _, m)) => {
            state.start(i, *m);
            true
        }
        None => false,
    }
}

/// The OS-side hold, released when dropped.
struct Hold {
    #[cfg(not(windows))]
    child: Option<std::process::Child>,
}

impl Hold {
    #[cfg(windows)]
    fn begin() -> Self {
        use windows_sys::Win32::System::Power::{
            SetThreadExecutionState, ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED,
        };
        // SAFETY: a plain flag call; it applies to this thread until changed or the thread ends.
        unsafe {
            SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED)
        };
        Self {}
    }
    #[cfg(target_os = "macos")]
    fn begin() -> Self {
        let child = std::process::Command::new("/usr/bin/caffeinate")
            .arg("-di")
            .spawn()
            .ok();
        Self { child }
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    fn begin() -> Self {
        let child = std::process::Command::new("systemd-inhibit")
            .args([
                "--what=idle:sleep",
                "--who=Pluto",
                "--why=Keep awake",
                "sleep",
                "infinity",
            ])
            .spawn()
            .ok();
        Self { child }
    }
}

impl Drop for Hold {
    fn drop(&mut self) {
        #[cfg(windows)]
        {
            use windows_sys::Win32::System::Power::{SetThreadExecutionState, ES_CONTINUOUS};
            // SAFETY: as above; back to normal sleep rules.
            unsafe { SetThreadExecutionState(ES_CONTINUOUS) };
        }
        #[cfg(not(windows))]
        if let Some(mut c) = self.child.take() {
            let _ = c.kill();
            let _ = c.wait();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn menu_ticks_the_running_choice_and_off_otherwise() {
        let Entry::Sub(label, items) = menu(None) else {
            panic!("a submenu")
        };
        assert_eq!(label, "Keep awake");
        assert!(items.contains(&Entry::Check(OFF, "Off", true)));
        let Entry::Sub(_, items) = menu(Some("awake:60")) else {
            panic!("a submenu")
        };
        assert!(items.contains(&Entry::Check("awake:60", "1 hour", true)));
        assert!(items.contains(&Entry::Check(OFF, "Off", false)));
    }

    #[test]
    fn starts_switches_and_stops() {
        let s = KeepAwake::default();
        assert!(on_menu(&s, "awake:30"));
        assert_eq!(s.current(), Some("awake:30"));
        assert!(on_menu(&s, "awake:on"));
        assert_eq!(s.current(), Some("awake:on"));
        assert!(on_menu(&s, OFF));
        assert_eq!(s.current(), None);
        assert!(!on_menu(&s, "pet:open"));
    }
}
