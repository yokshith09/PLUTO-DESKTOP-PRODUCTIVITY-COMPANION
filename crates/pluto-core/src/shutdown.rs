//! One way out (FR-27). Every exit runs the same steps, once, in the same order: the tray's Quit,
//! Windows shutting down or signing out, macOS powering off, and "restart to update".
//!
//! 1. Say `AppShuttingDown` on the bus, so whoever holds something unsaved writes it: app time
//!    and website time close their open stretch.
//! 2. Wait for those writes.
//! 3. Close the database: queued writes finish, the write-ahead log is folded in.
//!
//! The whole thing has [`LIMIT`]. Windows gives a program about five seconds before it tells the
//! person that the program is preventing the shutdown; Pluto must never be that program. If the
//! limit is reached Pluto exits anyway, and loses nothing already written: the database keeps
//! its write-ahead log, and the open stretch is in the usage journal (`usage::journal`).

use std::future::Future;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Once;
use std::time::Duration;

use crate::bus::EventBus;
use crate::clock::Clock;
use crate::db::Database;
use crate::events::Event;

/// How long saving may take before Pluto leaves anyway. Under the one second FR-27 allows.
pub const LIMIT: Duration = Duration::from_millis(900);

/// How the closing went.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Closed {
    /// Everything was saved and the database is closed.
    Clean,
    /// [`LIMIT`] was reached first. What was already written is safe.
    OutOfTime,
}

/// Makes the closing steps run once, however many exits ask for them.
pub struct Shutdown {
    begun: AtomicBool,
    once: Once,
}

impl Default for Shutdown {
    fn default() -> Self {
        Self::new()
    }
}

impl Shutdown {
    pub const fn new() -> Self {
        Self {
            begun: AtomicBool::new(false),
            once: Once::new(),
        }
    }

    /// Whether Pluto is on its way out. Background threads read this to stop.
    pub fn begun(&self) -> bool {
        self.begun.load(Ordering::SeqCst)
    }

    /// Run `steps` if nobody has. A second caller waits for the first to finish and does nothing,
    /// so no exit can end the process halfway through another one's saving.
    pub fn run(&self, steps: impl FnOnce()) {
        self.begun.store(true, Ordering::SeqCst);
        self.once.call_once(steps);
    }
}

/// Steps 1 to 3 above. `saved` ends once app time and website time have written what they held.
pub async fn close(
    db: &Database,
    bus: &EventBus,
    clock: &dyn Clock,
    saved: impl Future<Output = ()>,
    limit: Duration,
) -> Closed {
    bus.publish(Event::AppShuttingDown { at: clock.now_ms() });
    let steps = async {
        saved.await;
        db.shutdown().await;
    };
    match tokio::time::timeout(limit, steps).await {
        Ok(()) => Closed::Clean,
        Err(_) => Closed::OutOfTime,
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::AtomicUsize;
    use std::sync::Arc;
    use std::time::Instant;

    use chrono_tz::Tz;
    use serde_json::json;
    use tokio::sync::mpsc::UnboundedSender;

    use super::*;
    use crate::clock::FakeClock;
    use crate::settings_service::SettingsService;
    use crate::usage::UsageService;
    use crate::usage_collector::{Collector, Platform};

    const T0: i64 = 1_760_000_000_000;

    /// One app in front from the start, and never idle.
    struct OneApp;
    impl Platform for OneApp {
        fn start(&self, sink: UnboundedSender<Option<String>>) -> crate::error::Result<()> {
            let _ = sink.send(Some("Code.exe".into()));
            Ok(())
        }
        fn stop(&self) {}
        fn idle_ms(&self) -> Option<u64> {
            Some(0)
        }
    }

    #[tokio::test]
    async fn an_open_session_is_saved_and_the_database_is_left_clean() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("pluto.db");
        let bus = EventBus::default();
        let clock = Arc::new(FakeClock::new(T0, Tz::UTC));
        let db = Arc::new(Database::open(&path, bus.clone()).unwrap());
        let settings = Arc::new(SettingsService::new(db.clone(), clock.clone()));
        settings.set("tracking.apps", json!(true)).await.unwrap();
        let usage = Arc::new(UsageService::new(db.clone(), clock.clone()));
        let tracking = Collector::spawn(Arc::new(OneApp), usage, settings, clock.clone(), &bus);
        while !tracking.is_running() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        tokio::time::sleep(Duration::from_millis(50)).await; // the app in front is heard
        clock.advance_ms(7 * 60_000);

        let began = Instant::now();
        let closed = close(&db, &bus, &*clock, tracking.finish(), LIMIT).await;
        assert_eq!(closed, Closed::Clean);
        assert!(began.elapsed() < Duration::from_secs(1));
        assert!(!dir.path().join("pluto.db-wal").exists());

        // The file on its own holds the whole stretch, and nothing is left half done.
        let conn = crate::db::open_connection(&path).unwrap();
        crate::db::quick_check(&conn).unwrap();
        let (from, to): (i64, i64) = conn
            .query_row("SELECT started_at, ended_at FROM app_sessions", [], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
            .unwrap();
        assert_eq!((from, to), (T0, T0 + 7 * 60_000));
        let open: i64 = conn
            .query_row("SELECT COUNT(*) FROM usage_open", [], |r| r.get(0))
            .unwrap();
        assert_eq!(open, 0, "the journal is empty after a clean close");
    }

    #[tokio::test]
    async fn something_that_never_finishes_cannot_hold_up_the_computer() {
        let dir = tempfile::tempdir().unwrap();
        let bus = EventBus::default();
        let db = Database::open(&dir.path().join("pluto.db"), bus.clone()).unwrap();
        let clock = FakeClock::new(T0, Tz::UTC);
        let began = Instant::now();
        let limit = Duration::from_millis(100);
        let closed = close(&db, &bus, &clock, std::future::pending(), limit).await;
        assert_eq!(closed, Closed::OutOfTime);
        assert!(began.elapsed() < Duration::from_millis(900));
    }

    #[test]
    fn every_exit_may_ask_but_the_steps_run_once() {
        let shutdown = Arc::new(Shutdown::new());
        let runs = Arc::new(AtomicUsize::new(0));
        assert!(!shutdown.begun());
        let exits: Vec<_> = (0..4)
            .map(|_| {
                let (shutdown, runs) = (shutdown.clone(), runs.clone());
                std::thread::spawn(move || {
                    shutdown.run(|| {
                        std::thread::sleep(Duration::from_millis(50));
                        runs.fetch_add(1, Ordering::SeqCst);
                    });
                    // Whoever asked second also waited for the saving to finish.
                    runs.load(Ordering::SeqCst)
                })
            })
            .collect();
        for exit in exits {
            assert_eq!(exit.join().unwrap(), 1);
        }
        assert!(shutdown.begun());
    }
}
