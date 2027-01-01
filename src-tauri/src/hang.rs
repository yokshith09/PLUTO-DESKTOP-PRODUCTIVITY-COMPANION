//! Main-thread hang detector (owner 2026-12-04: "diagnose this properly"). Every 2 s a background
//! thread asks the main thread to stamp the time. If no stamp lands for 8 s, the main thread is
//! stuck: clicks, dragging, right-click and opening the dashboard all wait on it, while the pet's
//! page (hover) keeps working. The log then says so, with the last command a window sent, so the
//! next freeze names its cause instead of being guessed at.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Runtime};

const BEAT: Duration = Duration::from_secs(2);
/// How long without a beat counts as a hang.
pub const STUCK_MS: u64 = 8_000;

static LAST_BEAT: AtomicU64 = AtomicU64::new(0);
static LAST_COMMAND: Mutex<String> = Mutex::new(String::new());

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as u64)
}

/// Remember the command a window just sent (called for every invoke).
pub fn note_command(name: &str) {
    if let Ok(mut last) = LAST_COMMAND.lock() {
        last.clear();
        last.push_str(name);
    }
}

/// Whether a gap since the last beat means the main thread is stuck.
pub fn is_stuck(last_beat_ms: u64, now_ms: u64) -> bool {
    last_beat_ms != 0 && now_ms.saturating_sub(last_beat_ms) >= STUCK_MS
}

/// Start the detector. It only reads and logs; it never touches windows itself.
pub fn start<R: Runtime>(app: &AppHandle<R>) {
    LAST_BEAT.store(now_ms(), Ordering::SeqCst);
    let app = app.clone();
    let _ = std::thread::Builder::new()
        .name("pluto-hang-watch".into())
        .spawn(move || {
            let mut reported = false;
            loop {
                std::thread::sleep(BEAT);
                if crate::shutdown::begun() {
                    return;
                }
                // Queued, not waited on: a stuck main thread just never runs it.
                let _ = app.run_on_main_thread(|| LAST_BEAT.store(now_ms(), Ordering::SeqCst));
                let last = LAST_BEAT.load(Ordering::SeqCst);
                let now = now_ms();
                if is_stuck(last, now) {
                    if !reported {
                        let command = LAST_COMMAND.lock().map(|c| c.clone()).unwrap_or_default();
                        tracing::error!(
                            stuck_ms = now - last,
                            last_command = %command,
                            "main thread is stuck: clicks, menus and the dashboard will not respond"
                        );
                        reported = true;
                    }
                } else if reported {
                    tracing::warn!("main thread is responding again");
                    reported = false;
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_long_gap_is_a_hang_and_a_short_one_is_not() {
        assert!(!is_stuck(0, 100_000), "no beat yet is not a hang");
        assert!(!is_stuck(10_000, 10_000 + STUCK_MS - 1));
        assert!(is_stuck(10_000, 10_000 + STUCK_MS));
        assert!(
            !is_stuck(20_000, 10_000),
            "a clock going back is not a hang"
        );
    }

    #[test]
    fn the_last_command_is_kept() {
        note_command("pet_click");
        assert_eq!(*LAST_COMMAND.lock().unwrap(), "pet_click");
    }
}
