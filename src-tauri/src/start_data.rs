//! Opening the database at startup, recovering cleanly when the file is damaged, and stopping
//! without leaving broken windows when it cannot be opened for any other reason.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::UNIX_EPOCH;

use chrono::{Datelike, NaiveDate};
use pluto_core::bus::EventBus;
use pluto_core::clock::{Clock, SystemClock};
use pluto_core::db::recover::{self, Aside};
use pluto_core::db::Database;
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};

const MONTHS: [&str; 12] = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

/// Outcome of opening the database during setup.
pub enum Opened {
    Ready {
        db: Arc<Database>,
        aside: Option<Aside>,
    },
    /// Setup must return `Ok(())` without starting background work or showing windows.
    Stop,
}

fn file_name(path: &Path) -> String {
    path.file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "pluto.db".to_owned())
}

pub fn format_date(date: NaiveDate) -> String {
    let month = MONTHS
        .get(date.month0() as usize)
        .copied()
        .unwrap_or("January");
    format!("{} {month} {}", date.day(), date.year())
}

fn backup_date(backup: &Path, clock: &SystemClock) -> String {
    let modified_ms = std::fs::metadata(backup)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or_else(|| clock.now_ms());
    format_date(clock.local_date(modified_ms))
}

pub fn damaged_message(damaged_name: &str, backup_date: Option<&str>) -> String {
    match backup_date {
        Some(date) => format!(
            "Pluto's data file was damaged and couldn't be opened. Nothing was deleted: the damaged file is kept as {damaged_name} in Pluto's data folder.\n\nPluto has a backup from {date}. Use it? Anything added after that date is only in the damaged file."
        ),
        None => format!(
            "Pluto's data file was damaged and couldn't be opened. Pluto started empty. Nothing was deleted: the damaged file is kept as {damaged_name} in Pluto's data folder."
        ),
    }
}

pub fn choose_failed_message(damaged_name: &str, backup_name: &str) -> String {
    format!(
        "Pluto couldn't prepare the backup to restore. Both files are still in Pluto's data folder: {damaged_name} and {backup_name}."
    )
}

/// Destroy every window so a failed startup never leaves a window running without app state.
fn destroy_windows<R: Runtime>(app: &AppHandle<R>) {
    for window in app.webview_windows().into_values() {
        let _ = window.destroy();
    }
}

fn show_error_and_exit<R: Runtime>(app: &AppHandle<R>, message: String) {
    destroy_windows(app);
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let asker = app.clone();
        let _ = tauri::async_runtime::spawn_blocking(move || {
            asker
                .dialog()
                .message(message)
                .title("Pluto")
                .buttons(MessageDialogButtons::Ok)
                .blocking_show()
        })
        .await;
        app.exit(1);
    });
}

/// Finish any pending backup swap, then open the database. If the file is damaged, set it aside
/// and open a fresh empty database while remembering what was kept so [`notify_if_recovered`] can
/// ask the person after startup finishes.
pub fn open_or_recover<R: Runtime>(
    app: &AppHandle<R>,
    db_path: &Path,
    bus: &EventBus,
    clock: &SystemClock,
) -> Opened {
    if let Err(error) = recover::finish_choice(db_path, clock.now_ms()) {
        tracing::warn!(%error, "couldn't finish switching to the chosen database backup");
    }
    match Database::open(db_path, bus.clone()) {
        Ok(db) => Opened::Ready {
            db: Arc::new(db),
            aside: None,
        },
        Err(open_err) => {
            if !recover::is_damaged(db_path) {
                tracing::error!(code = ?open_err.code, "couldn't open the database");
                show_error_and_exit(app, open_err.message);
                return Opened::Stop;
            }
            let aside = match recover::set_aside(db_path, clock.now_ms()) {
                Ok(aside) => aside,
                Err(error) => {
                    tracing::error!(%error, "couldn't set the damaged database aside");
                    show_error_and_exit(app, open_err.message);
                    return Opened::Stop;
                }
            };
            tracing::error!(
                damaged = %aside.damaged.display(),
                has_backup = aside.backup.is_some(),
                "database was damaged; set it aside and started empty"
            );
            match Database::open(db_path, bus.clone()) {
                Ok(db) => Opened::Ready {
                    db: Arc::new(db),
                    aside: Some(aside),
                },
                Err(fresh_err) => {
                    tracing::error!(code = ?fresh_err.code, "couldn't create a fresh database");
                    show_error_and_exit(app, fresh_err.message);
                    Opened::Stop
                }
            }
        }
    }
}

/// Show the recovery dialog after startup finishes (also on login launch). Never runs on the main
/// thread because `blocking_show` blocks the calling thread.
pub fn notify_if_recovered<R: Runtime>(
    app: AppHandle<R>,
    db_path: PathBuf,
    clock: Arc<SystemClock>,
    aside: Option<Aside>,
) {
    let Some(aside) = aside else {
        return;
    };
    let damaged_name = file_name(&aside.damaged);
    tauri::async_runtime::spawn(async move {
        let Some(backup_path) = aside.backup else {
            let msg = damaged_message(&damaged_name, None);
            let _ = tauri::async_runtime::spawn_blocking(move || {
                app.dialog()
                    .message(msg)
                    .title("Pluto")
                    .buttons(MessageDialogButtons::Ok)
                    .blocking_show()
            })
            .await;
            return;
        };

        let date = backup_date(&backup_path, &clock);
        let msg = damaged_message(&damaged_name, Some(&date));
        let asker = app.clone();
        let yes = tauri::async_runtime::spawn_blocking(move || {
            asker
                .dialog()
                .message(msg)
                .title("Pluto")
                .buttons(MessageDialogButtons::OkCancelCustom(
                    "Use the backup".into(),
                    "Start empty".into(),
                ))
                .blocking_show()
        })
        .await
        .unwrap_or(false);
        if !yes {
            return;
        }
        match recover::choose_backup(&db_path, &backup_path) {
            Ok(()) => app.request_restart(),
            Err(error) => {
                tracing::error!(%error, "couldn't prepare the backup to restore");
                let backup_name = file_name(&backup_path);
                let msg = choose_failed_message(&damaged_name, &backup_name);
                let _ = tauri::async_runtime::spawn_blocking(move || {
                    app.dialog()
                        .message(msg)
                        .title("Pluto")
                        .buttons(MessageDialogButtons::Ok)
                        .blocking_show()
                })
                .await;
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_dates_without_locale() {
        let d = NaiveDate::from_ymd_opt(2026, 12, 28).unwrap();
        assert_eq!(format_date(d), "28 December 2026");
        let d = NaiveDate::from_ymd_opt(2027, 1, 3).unwrap();
        assert_eq!(format_date(d), "3 January 2027");
    }

    #[test]
    fn builds_recovery_messages_with_exact_wording() {
        assert_eq!(
            damaged_message("pluto.db.damaged-123", Some("28 December 2026")),
            "Pluto's data file was damaged and couldn't be opened. Nothing was deleted: the damaged file is kept as pluto.db.damaged-123 in Pluto's data folder.\n\nPluto has a backup from 28 December 2026. Use it? Anything added after that date is only in the damaged file."
        );
        assert_eq!(
            damaged_message("pluto.db.damaged-123", None),
            "Pluto's data file was damaged and couldn't be opened. Pluto started empty. Nothing was deleted: the damaged file is kept as pluto.db.damaged-123 in Pluto's data folder."
        );
        let failed = choose_failed_message("pluto.db.damaged-123", "pluto.db.backup-123");
        assert!(failed.contains("pluto.db.damaged-123"));
        assert!(failed.contains("pluto.db.backup-123"));
    }
}
