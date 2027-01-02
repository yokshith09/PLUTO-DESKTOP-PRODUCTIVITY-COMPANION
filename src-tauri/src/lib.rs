//! Pluto desktop shell. Thin by design: windows, tray and OS integration live
//! here; logic lives in `pluto-core` (ADR-002).

mod account;
mod autostart;
mod awake;
mod calendar;
mod callmode;
mod class_alerts;
mod clipboard;
mod controls;
mod count;
mod devwatch;
mod earlier_app;
mod gamemode;
mod hang;
mod invites;
mod ipc;
mod jump;
mod launch;
mod logs;
mod mcp;
mod media;
mod mic;
mod note_window;
mod notify;
mod pet;
mod pets;
mod pipe_acl;
mod resources;
mod shortcuts;
mod shutdown;
mod sites;
mod spend;
mod store;
mod tabs;
mod tantrum;
mod tidy;
mod tracking;
mod tray;
mod typing;
mod updates;
mod vault;
mod vault_os;
mod volume;
mod window_policy;
mod workspace;
mod xlsx;

use std::sync::Arc;

use pluto_core::bus::{EventBus, Recv};
use pluto_core::clock::{Clock, SystemClock};
use pluto_core::db::Database;
use pluto_core::events::Event;
use pluto_core::notes;
use pluto_core::reminders::{self, ReminderScheduler};
use pluto_core::scheduler::{DbLastSeen, Scheduler};
use pluto_core::settings_service::SettingsService;
use pluto_core::usage::{self, UsageService};
use tauri::{AppHandle, Emitter, Manager, RunEvent, WindowEvent};
use tauri_plugin_window_state::StateFlags;

/// What the dashboard window remembers between runs: size and place. Not whether it was showing
/// (Pluto decides that at startup: hidden for `--hidden`, shown otherwise), and not maximized: the
/// window opens at its largest size and can only be made smaller (owner 2026-11-29).
pub(crate) fn window_state_flags() -> StateFlags {
    StateFlags::all() - StateFlags::VISIBLE - StateFlags::MAXIMIZED
}

/// Putting the dashboard away (closing it, the pet's double click, the shortcut) locks the diary,
/// and tells the page so it drops what it shows. The text never stays readable behind a hidden window.
pub(crate) fn lock_diary<R: tauri::Runtime>(app: &AppHandle<R>) {
    if let Some(core) = app.try_state::<Core>() {
        pluto_core::diary::lock(&core.diary);
    }
    let _ = app.emit_to("main", "pluto://command", "diary-locked");
}

/// What the shell needs at shutdown.
pub(crate) struct Core {
    pub(crate) db: Arc<Database>,
    pub(crate) bus: EventBus,
    pub(crate) clock: Arc<SystemClock>,
    /// The diary key, in memory only while unlocked.
    pub(crate) diary: pluto_core::diary::Diary,
}

/// Background tasks that live as long as the app. They park on the bus or a timer between
/// events, so they cost nothing while idle. Dropping the schedulers stops them.
#[allow(dead_code)] // held only so the tasks are not dropped
struct Background {
    day: Scheduler,
    reminders: ReminderScheduler,
}

/// Tell time tracking which windows are Pluto's own (again after the dashboard is rebuilt).
pub(crate) fn register_own_windows<R: tauri::Runtime>(app: &AppHandle<R>) {
    #[cfg(windows)]
    {
        let own: Vec<_> = [pet::LABEL, "main"]
            .into_iter()
            .filter_map(|label| {
                let hwnd = app.get_webview_window(label)?.hwnd().ok()?;
                Some((hwnd.0, label))
            })
            .collect();
        tracking::win::set_own_windows(&own);
    }
    #[cfg(not(windows))]
    let _ = app;
}

/// Quit path (R0-03): save everything (the one shared way out, `shutdown.rs`), then exit every
/// process.
pub(crate) fn quit(app: &AppHandle) {
    shutdown::run(app);
    app.exit(0);
}

/// Bus -> every webview (TRD §3). A lagging subscriber tells the UI to refetch.
fn forward_events(app: AppHandle, bus: &EventBus) {
    let mut events = bus.subscribe();
    tauri::async_runtime::spawn(async move {
        loop {
            match events.recv().await {
                Recv::Event(event) => {
                    if let Event::ReminderDue { reminder, .. } = &event {
                        notify::reminder(&app, reminder);
                    }
                    let _ = app.emit("pluto://event", &event);
                }
                Recv::Resync { .. } => {
                    let at = SystemClock::new().now_ms();
                    let _ = app.emit("pluto://event", &Event::ResyncRequired { at });
                }
                Recv::Closed => break,
            }
        }
    });
}

/// WebView2 ignores `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` once the app passes its own browser
/// arguments, and wry always does. The end-to-end driver hands its debugging flags over that
/// variable, so on Windows we append it to each window's arguments ourselves (R11). Unset in
/// normal use, so this changes nothing for users.
fn forward_webview_args(context: &mut tauri::Context) {
    #[cfg(windows)]
    if let Some(extra) = std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS")
        .ok()
        .filter(|v| !v.trim().is_empty())
    {
        for window in &mut context.config_mut().app.windows {
            window.additional_browser_args = Some(format!(
                "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection {extra}"
            ));
        }
    }
    #[cfg(not(windows))]
    let _ = context;
}

/// `Pluto --mcp-bridge`: run as an assistant's bridge and exit, before any window, tray or
/// single-instance rule (owner 2026-11-02). `None` means start the app as usual.
pub fn bridge_main() -> Option<i32> {
    let args = std::env::args().collect::<Vec<_>>();
    store::check(&args)
        .or_else(|| count::removed_main(&args))
        .or_else(|| mcp::bridge_main(&args))
}

/// The data can't be opened. Say why in a system message and stop: there is no window to say it in,
/// and carrying on would mean starting empty.
fn cannot_start(message: &str) -> ! {
    tracing::error!("couldn't open the database, so Pluto stopped");
    #[cfg(any(windows, target_os = "macos"))]
    rfd::MessageDialog::new()
        .set_level(rfd::MessageLevel::Error)
        .set_title("Pluto can't start")
        .set_description(message)
        .show();
    eprintln!("{message}");
    std::process::exit(1);
}

pub fn run() {
    let mut context = tauri::generate_context!();
    forward_webview_args(&mut context);
    let app = tauri::Builder::default()
        // A second launch focuses the existing window and exits (R0-01).
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // A second login-item launch (`--hidden`) must not pop the window up.
            if !autostart::is_hidden_launch(&args) {
                tray::show_main(app);
            }
        }))
        // F0-09: the login item starts Pluto with `--hidden` (quiet start in the tray).
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![autostart::HIDDEN_FLAG]),
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        // Only used from Rust: the file dialogs for export and import. The webview never gets a path.
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        // The dashboard opens at its last size and place (first run: the size in tauri.conf.json,
        // not maximized). The pet places itself.
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_denylist(&[pet::LABEL])
                .with_filter(|label| !label.starts_with(note_window::PREFIX))
                .with_state_flags(window_state_flags())
                .build(),
        )
        .invoke_handler({
            // Every call passes the window check first (src/window_policy.rs).
            let handler: Box<dyn Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync> =
                Box::new(tauri::generate_handler![
            ipc::settings_get_all,
            mcp::mcp_assistants,
            mcp::mcp_connect,
            mcp::mcp_approvals_get,
            mcp::mcp_approvals_set,
            mcp::mcp_disconnect,
            mcp::mcp_listening,
            mcp::mcp_undo,
            mcp::pet_answer,
            mcp::pet_waiting,
            mcp::pet_focus_chat,
            mcp::mcp_developer,
            mcp::mcp_perms_get,
            mcp::mcp_perms_set,
            devwatch::dev_git_watch,
            devwatch::dev_git_add_folder,
            devwatch::dev_git_remove_folder,
            devwatch::dev_git_events,
            mcp::dev_chat_events,
            devwatch::project_path_pick,
            devwatch::project_path_open,
            launch::launch_set_run,
            vault::vault_status,
            vault::vault_lock_minutes,
            vault::vault_create,
            vault::vault_unlock,
            vault::vault_lock,
            vault::vault_password,
            vault::vault_restore,
            vault::vault_erase,
            vault::vault_reveal,
            vault::vault_copy,
            vault::credential_list,
            vault::credential_save,
            vault::credential_delete,
            vault::env_scan,
            vault::env_import,
            vault::env_example,
            vault::env_plan,
            vault::env_write,
            workspace::setup_get,
            workspace::setup_add,
            workspace::setup_step_update,
            workspace::setup_step_done,
            workspace::setup_step_move,
            workspace::setup_step_delete,
            workspace::setup_tool_remove,
            workspace::setup_tool_choices,
            workspace::setup_suggest,
            workspace::setup_check,
            workspace::setup_project_rename,
            workspace::setup_project_forget,
            calendar::calendar_events,
            calendar::calendar_check,
            resources::system_resources,
            resources::system_top_apps,
            clipboard::clipboard_list,
            clipboard::clipboard_copy,
            clipboard::clipboard_clear,
            spend::assistant_spend,
            controls::controls_get,
            controls::controls_set_wifi,
            controls::controls_set_bluetooth,
            controls::controls_set_brightness,
            controls::controls_set_plan,
            volume::volume_get,
            volume::volume_set,
            volume::volume_mute,
            volume::mic_toggle,
            tray::main_pending_command,
            mcp::mcp_activity,
            ipc::setting_set,
            ipc::prefs_get,
            ipc::prefs_set,
            ipc::notes_list,
            ipc::note_get,
            ipc::note_create,
            ipc::note_update,
            ipc::note_set_pinned,
            ipc::note_set_archived,
            ipc::note_delete,
            ipc::note_restore,
            ipc::notes_search,
            ipc::bin_list,
            ipc::note_purge,
            ipc::bin_empty,
            ipc::note_discard_if_empty,
            ipc::reminders_list,
            ipc::reminder_create,
            ipc::reminder_update,
            ipc::reminder_set_done,
            ipc::reminder_star,
            ipc::reminder_delete,
            ipc::courses_list,
            ipc::course_create,
            ipc::course_rename,
            ipc::course_delete,
            ipc::exams_from,
            ipc::exam_add,
            ipc::exam_delete,
            ipc::task_set_course,
            ipc::note_set_course,
            ipc::course_links,
            ipc::weekly_report,
            ipc::course_cards,
            ipc::course_detail,
            ipc::course_edit,
            ipc::classes_list,
            ipc::class_add,
            ipc::class_update,
            ipc::class_delete,
            ipc::classes_preview,
            ipc::classes_import,
            ipc::classes_export,
            ipc::classes_xlsx_to_csv,
            ipc::diary_status,
            ipc::diary_setup,
            ipc::diary_unlock,
            ipc::diary_recover,
            ipc::diary_lock,
            ipc::diary_days,
            ipc::diary_get,
            ipc::diary_save,
            ipc::diary_entries,
            ipc::diary_entries_save,
            ipc::diary_overview,
            ipc::diary_search,
            ipc::diary_erase,
            ipc::labels_list,
            ipc::label_create,
            ipc::label_rename,
            ipc::label_delete,
            ipc::tasks_query,
            ipc::task_quick_add,
            ipc::task_transition,
            ipc::task_update,
            ipc::task_get,
            ipc::task_history,
            ipc::task_defer,
            ipc::task_delete,
            ipc::task_set_links,
            ipc::task_star,
            ipc::task_set_plan,
            ipc::task_tick,
            ipc::task_repeat_days,
            ipc::focus_start,
            ipc::focus_current,
            ipc::focus_between,
            ipc::focus_task_total,
            ipc::focus_pause,
            ipc::focus_extend,
            ipc::focus_stop,
            ipc::focus_finish,
            ipc::retention_preview,
            ipc::retention_apply,
            ipc::tasks_binned,
            ipc::reminders_binned,
            ipc::reminder_restore,
            ipc::reminder_purge,
            ipc::meetings_binned,
            ipc::meeting_restore,
            ipc::meeting_purge,
            ipc::task_restore,
            ipc::work_updates_list,
            ipc::work_update_add,
            ipc::work_update_delete,
            ipc::daily_log_get,
            ipc::usage_summary,
            ipc::usage_spans,
            ipc::usage_days,
            ipc::app_set_category,
            ipc::usage_app_sessions,
            ipc::usage_domain_sessions,
            ipc::tracking_status,
            ipc::usage_delete,
            ipc::usage_domains,
            ipc::domain_set_tracked,
            ipc::domain_set_category,
            ipc::usage_record_domain,
            tabs::pet_open_tabs,
            pets::pets_list,
            account::account_look,
            account::account_send_code,
            account::account_sign_in,
            account::account_sign_out,
            account::account_delete,
            invites::invites_look,
            invites::invites_status,
            invites::invites_redeem,
            pets::pets_import,
            pets::pets_import_zip,
            pets::pets_remove,
            pets::pets_sheet,
            pets::pets_special,
            tabs::pet_close_tab,
            tabs::pet_tabs_report,
            ipc::data_export,
            ipc::data_protection,
            tidy::memory_tidy,
            ipc::data_recovery_save,
            ipc::data_import,
            ipc::data_delete_all,
            ipc::open_url,
            ipc::meetings_list,
            ipc::meeting_get,
            ipc::meeting_create,
            ipc::meeting_update,
            ipc::meeting_delete,
            ipc::action_item_convert,
            ipc::participants_suggest,
            pet::pet_hover,
            pet::pet_solid,
            pet::pet_grab,
            pet::pet_drop,
            pet::pet_still,
            pet::pet_stroll,
            pet::pet_click,
            pet::pet_double_click,
            pet::pet_command,
            media::pet_media,
            pet::pet_menu,
            notify::notification_test,
            note_window::note_window_open,
            ipc::app_paths,
            ipc::folder_open,
            ipc::settings_reset,
            updates::update_status,
            updates::update_check,
            updates::update_download,
            updates::update_install,
            notify::notification_settings_open,
        ]);
            move |invoke| {
                let label = invoke.message.webview().label().to_owned();
                let command = invoke.message.command().to_owned();
                hang::note_command(&command);
                if !window_policy::allowed(&label, &command) {
                    tracing::warn!(%label, %command, "refused a command from a window that may not use it");
                    invoke.resolver.reject(pluto_core::error::AppError::validation(
                        "window",
                        "This window can't do that. Open Pluto's dashboard.",
                    ));
                    return true;
                }
                handler(invoke)
            }
        })
        .on_window_event(|window, event| {
            // macOS: which Pluto window has the keyboard decides whether Pluto's time counts.
            #[cfg(target_os = "macos")]
            if let WindowEvent::Focused(focused) = event {
                tracking::mac::set_focused(window.label(), *focused);
            }
            // The dashboard left open overnight is used again when somebody comes back to it.
            if window.label() == "main" && matches!(event, WindowEvent::Focused(true)) {
                count::used();
            }
            // Closing the main window hides it; the process keeps running (R0-03).
            if window.label() == pet::LABEL {
                match event {
                    WindowEvent::Moved(p) => pet::on_moved(window.app_handle(), p.x, p.y),
                    // B1: an OS close (Alt+F4, sign-out) only hides the pet for now; it never
                    // turns "Show the pet" off, so it comes back on the next start.
                    WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                    // A display scale change can leave the pet the wrong size or off-screen.
                    WindowEvent::ScaleFactorChanged { .. } => pet::reapply(window.app_handle()),
                    _ => {}
                }
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    pet::hide_main(window.app_handle());
                }
            }
        })
        .setup(|app| {
            // `PLUTO_DATA_DIR` keeps data and logs in one folder of your choice: the end-to-end
            // tests use it so they never touch the real data. Unset, the OS's usual folders.
            let (data_dir, log_dir, own_folder) = match std::env::var_os("PLUTO_DATA_DIR") {
                Some(dir) if !dir.is_empty() => {
                    let dir = std::path::PathBuf::from(dir);
                    (dir.clone(), dir.join("logs"), false)
                }
                // The Microsoft Store copy keeps its data in the package's own folder (store.rs).
                _ => match store::data_dir() {
                    Some(dir) => (dir.clone(), dir.join("logs"), true),
                    None => (app.path().app_data_dir()?, app.path().app_log_dir()?, true),
                },
            };
            // Logs first, so everything after (including a failed start) is recorded.
            let logs = logs::init(&log_dir).map(Arc::new);
            if let Some(logs) = &logs {
                app.manage(logs.clone());
            }
            #[cfg(windows)]
            tracking::win::trace::set_folder(&data_dir);
            register_own_windows(app.handle());
            hang::start(app.handle());
            // An earlier build kept its data in a folder named after its old identifier; copy it
            // across once (never moved, never overwritten) so an update doesn't open empty.
            // The Store copy does the same with what the website copy kept.
            if own_folder {
                use pluto_core::legacy_data::{carry_over, copy_from_website, old_dir_beside};
                let packaged = store::family().is_some();
                let from = if packaged {
                    Some(app.path().app_data_dir()?)
                } else {
                    old_dir_beside(&data_dir)
                };
                if let Some(from) = from {
                    let carry = if packaged {
                        copy_from_website
                    } else {
                        carry_over
                    };
                    match carry(&from, &data_dir) {
                        Ok(done) if done.database_files > 0 => tracing::info!(
                            files = done.database_files,
                            characters = done.pet_packs,
                            "carried data over from the earlier folder"
                        ),
                        Ok(_) => {}
                        Err(error) => tracing::warn!(
                            %error,
                            "couldn't carry data over from the earlier folder; it is untouched"
                        ),
                    }
                }
            }
            std::fs::create_dir_all(&data_dir)?;
            app.manage(ipc::AppPaths {
                data_dir: data_dir.clone(),
                database: data_dir.join("pluto.db"),
                logs: log_dir,
            });

            let bus = EventBus::default();
            let clock = Arc::new(SystemClock::new());
            // Encrypted on Windows, where the system keeps the key without asking (owner
            // 2027-01-02). Not on a Mac yet: until Pluto is signed by an Apple developer account,
            // macOS would ask for the login password after every update before Pluto could start.
            let keys = vault_os::key_store();
            let keys = cfg!(windows).then_some(&*keys);
            let (db, protection) =
                match pluto_core::db::cipher::open(&data_dir.join("pluto.db"), keys, bus.clone()) {
                    Ok(opened) => opened,
                    Err(error) => cannot_start(&error.message),
                };
            tracing::info!(encrypted = protection.encrypted, "opened the database");
            app.manage(protection);
            let db = Arc::new(db);

            let settings = Arc::new(SettingsService::new(db.clone(), clock.clone()));
            app.manage(settings.clone());
            let usage_service = Arc::new(UsageService::new(db.clone(), clock.clone()));
            app.manage(usage_service.clone());
            forward_events(app.handle().clone(), &bus);
            app.manage(Core {
                db: db.clone(),
                bus: bus.clone(),
                clock: clock.clone(),
                diary: pluto_core::diary::Diary::default(),
            });

            // Everything below subscribes to the bus before anything can publish to it.
            let dyn_clock: Arc<dyn Clock> = clock.clone();
            let background = tauri::async_runtime::block_on(async {
                // The Bin is swept at startup and on every day rollover (no timer of its own).
                notes::spawn_bin_janitor(db.clone(), dyn_clock.clone(), &bus);
                let (sweep_db, sweep_clock) = (db.clone(), dyn_clock.clone());
                tauri::async_runtime::spawn(async move {
                    if let Err(error) = notes::purge_expired(&sweep_db, &*sweep_clock).await {
                        tracing::warn!(code = ?error.code, "couldn't clear old notes out of the Bin at startup");
                    }
                });
                // Reminders missed while Pluto was closed fire once, right after start.
                let reminders = reminders::spawn_scheduler(db.clone(), dyn_clock.clone(), &bus);
                // Old usage is purged the same way: at startup and on every day rollover.
                usage::spawn_janitor(usage_service.clone(), &bus);
                let sweep = usage_service.clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(error) = sweep.purge_expired().await {
                        tracing::warn!(code = ?error.code, "couldn't clear old usage data at startup");
                    }
                });
                // App tracking is opt-in: this only starts the OS source if `tracking.apps` is on.
                // Website time from the address bar: only while `tracking.apps` and `tracking.sites` are on.
                let sites = sites::start(usage_service.clone(), settings.clone(), dyn_clock.clone(), &bus);
                let tracking = tracking::start(usage_service, settings.clone(), dyn_clock.clone(), &bus)
                    .unwrap_or_else(|_unsupported| tracking::Tracking::unsupported());
                let day = Scheduler::spawn(dyn_clock, DbLastSeen(db.clone()), bus.clone());
                (Background { day, reminders }, tracking, sites)
            });
            let (background, tracking, sites) = background;
            app.manage(background);
            app.manage(sites);
            app.manage(tracking);

            tray::setup_tray(app.handle(), &tray::MenuRegistry::base(), quit)?;
            autostart::start(app.handle().clone(), settings.clone(), &bus);
            // A Mac has no installer step: offer to clear away an earlier build, once.
            #[cfg(target_os = "macos")]
            earlier_app::offer_removal(app.handle().clone(), settings.clone());
            app.manage(Arc::new(pet::PetState::default()));
            app.manage(calendar::CalendarCache::default());
            app.manage(resources::ResourceReader::default());
            app.manage(resources::ProcessReader::default());
            app.manage(account::AccountState::default());
            app.manage(tray::PendingCommand::default());
            app.manage(awake::KeepAwake::default());
            app.manage(gamemode::GameMode::default());
            app.manage(clipboard::Clipboard::default());
            let vault_home = vault::VaultHome::new(&data_dir, clock.clone());
            app.manage(vault_home.clone());
            vault::start(app.handle().clone(), vault_home, clock.clone());
            app.on_menu_event(|app, event| pet::on_menu(app, event.id().as_ref()));
            pet::start(app.handle().clone(), settings.clone(), &bus);
            // The anonymous daily count (release builds only); never in test runs with their own folder.
            if own_folder {
                count::start(data_dir.clone());
            }
            updates::start(
                app.handle(),
                settings.clone(),
                clock.clone(),
                &data_dir,
                own_folder,
            )?;
            shortcuts::start(app.handle().clone(), settings.clone(), &bus);
            typing::start(app.handle().clone(), settings.clone(), &bus);
            tantrum::start(app.handle().clone(), settings.clone());
            let class_rearm = class_alerts::Rearm::default();
            app.manage(class_rearm.clone());
            class_alerts::start(app.handle().clone(), class_rearm);
            // MCP: the private pipe for assistants, only while switched on (off by default).
            app.manage(mcp::Mcp::default());
            mcp::start(app.handle().clone(), settings.clone(), &bus, data_dir.clone());
            app.manage(devwatch::DevWatch::default());
            devwatch::start(app.handle().clone(), settings.clone());
            callmode::start(app.handle().clone(), settings.clone());
            clipboard::start(app.handle().clone(), settings.clone());
            if let Some(logs) = logs {
                logs::follow_setting(logs, settings.clone(), &bus);
            }
            // The window is created hidden; a normal launch shows it, a login launch does not.
            if !autostart::is_hidden_launch(std::env::args()) && !store::opened_by_login() {
                tray::show_main(app.handle());
            } else {
                // A quiet start at login doesn't keep the dashboard's page in memory until it's opened.
                tray::close_main(app.handle());
            }
            Ok(())
        })
        .build(context)
        .expect("failed to build Pluto");

    app.run(|app, event| match event {
        // The last window closing must not end the process; only `quit` does (code is Some).
        RunEvent::ExitRequested {
            api, code: None, ..
        } => api.prevent_exit(),
        // The computer is shutting down, or Pluto is quitting or restarting (FR-27).
        RunEvent::Exit => shutdown::run(app),
        _ => {}
    });
}
