//! Every way out of Pluto ends here (FR-27); the steps themselves are `pluto_core::shutdown`.
//!
//! How each exit arrives:
//!
//! * **Tray or pet, Quit**: [`crate::quit`], then `RunEvent::Exit`.
//! * **Windows shutting down, restarting or signing out**: Windows first asks every window
//!   (`WM_QUERYENDSESSION`). Neither Pluto nor tao answers that itself, so Windows' own default
//!   answer, "yes", is given and nobody is told that Pluto is preventing the shutdown. Then comes
//!   `WM_ENDSESSION`, which tao (0.37) turns into `RunEvent::Exit` on the main thread and ends
//!   the process as soon as that returns. So no window needs subclassing; this module only has
//!   to do the saving inside `RunEvent::Exit`. An installer closing Pluto through Windows'
//!   Restart Manager takes the same road.
//! * **macOS log out, restart, power off, Cmd+Q**: `applicationWillTerminate`, which tao also
//!   turns into `RunEvent::Exit`.
//! * **Restart to update**: on Windows the updater ends the process itself once the installer
//!   runs, so it calls [`run_from_anywhere`] first (`updates.rs`); on macOS Pluto restarts
//!   through `RunEvent::Exit`.
//!
//! One gap, accepted: tao can't deliver the event while Pluto's own right-click menu is open. Then
//! at most the last minute of tracked time is missing until the next start recovers the rest.

use std::sync::Arc;
use std::time::Duration;

use pluto_core::shutdown::{self, Closed, Shutdown};
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_window_state::AppHandleExt;

use crate::{logs, sites, tracking, vault, window_state_flags, Core};

static SHUTDOWN: Shutdown = Shutdown::new();

/// Whether Pluto is on its way out.
pub fn begun() -> bool {
    SHUTDOWN.begun()
}

/// Save everything and close the database, once. Call on the main thread (reading the windows'
/// places needs it); from any other thread use [`run_from_anywhere`].
pub fn run<R: Runtime>(app: &AppHandle<R>) {
    SHUTDOWN.run(|| {
        let began = std::time::Instant::now();
        // The vault's key and a copied value don't outlive Pluto. This also waits for a value
        // that is being saved.
        if let Some(home) = app.try_state::<vault::Home>() {
            home.lock();
        }
        let _ = app.save_window_state(window_state_flags());
        let Some(core) = app.try_state::<Core>() else {
            return; // closed before it had finished starting
        };
        let saved = async {
            if let Some(tracking) = app.try_state::<tracking::Tracking>() {
                tracking.finish().await;
            }
            if let Some(sites) = app.try_state::<sites::Sites>() {
                sites.finish().await;
            }
        };
        let closed = tauri::async_runtime::block_on(shutdown::close(
            &core.db,
            &core.bus,
            &*core.clock,
            saved,
            shutdown::LIMIT,
        ));
        let took_ms = began.elapsed().as_millis() as u64;
        match closed {
            Closed::Clean => tracing::info!(took_ms, "Pluto closed; everything is saved"),
            Closed::OutOfTime => tracing::warn!(took_ms, "Pluto closed before it finished saving"),
        }
        if let Some(logs) = app.try_state::<Arc<logs::Logs>>() {
            logs.close();
        }
    });
}

/// [`run`] on the main thread, waiting for it a little longer than it may take.
pub fn run_from_anywhere<R: Runtime>(app: &AppHandle<R>) {
    let (done, wait) = std::sync::mpsc::channel();
    let on_main = app.clone();
    let queued = app.run_on_main_thread(move || {
        run(&on_main);
        let _ = done.send(());
    });
    if queued.is_ok() {
        let _ = wait.recv_timeout(shutdown::LIMIT + Duration::from_millis(600));
    }
}
