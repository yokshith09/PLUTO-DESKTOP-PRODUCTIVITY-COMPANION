//! Tray icon, menu registry and window show/hide (F0-08).
//!
//! The menu is built from a registry: Open and Quit ship now; later features register
//! their own entries, and unbuilt actions are hidden, not greyed (PRD R1-84).

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Runtime};

pub const ID_OPEN: &str = "open";
pub const ID_QUIT: &str = "quit";
/// Handled by the pet module (`pet::on_menu`), like the pet's own menu.
pub const ID_PET: &str = "pet:toggle";
/// Puts the pet back at the bottom-right of the main screen and shows it (bug B6).
pub const ID_PET_BACK: &str = "pet:back";

/// Where an entry sits. Groups are separated by a single separator. `Create`, `Pet` and
/// `Settings` are claimed by F1-01, F1-22 and F1-25 when those land.
#[allow(dead_code)]
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Group {
    Open,
    Create,
    Pet,
    Settings,
    Quit,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Entry {
    pub id: &'static str,
    pub label: String,
    pub group: Group,
    pub order: u8,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Slot {
    Item(Entry),
    Separator,
}

#[derive(Default)]
pub struct MenuRegistry {
    entries: Vec<Entry>,
}

impl MenuRegistry {
    /// The entries that exist today (F0-08).
    pub fn base() -> Self {
        let mut r = Self::default();
        r.register(Entry {
            id: ID_OPEN,
            label: "Open Pluto".into(),
            group: Group::Open,
            order: 0,
        });
        r.register(Entry {
            id: ID_PET,
            label: "Show or hide pet".into(),
            group: Group::Pet,
            order: 0,
        });
        r.register(Entry {
            id: ID_PET_BACK,
            label: "Bring the pet back".into(),
            group: Group::Pet,
            order: 1,
        });
        r.register(Entry {
            id: ID_QUIT,
            label: "Quit Pluto".into(),
            group: Group::Quit,
            order: 0,
        });
        r
    }

    /// Add or replace (by id) an entry.
    pub fn register(&mut self, entry: Entry) {
        self.entries.retain(|e| e.id != entry.id);
        self.entries.push(entry);
    }

    /// Entries sorted by group then order, with one separator between non-empty groups
    /// and none at the start or end.
    pub fn slots(&self) -> Vec<Slot> {
        let mut sorted = self.entries.clone();
        sorted.sort_by_key(|e| (e.group, e.order));
        let mut out = Vec::with_capacity(sorted.len() * 2);
        let mut last: Option<Group> = None;
        for e in sorted {
            if last.is_some_and(|g| g != e.group) {
                out.push(Slot::Separator);
            }
            last = Some(e.group);
            out.push(Slot::Item(e));
        }
        out
    }
}

fn build_menu<R: Runtime>(app: &AppHandle<R>, registry: &MenuRegistry) -> tauri::Result<Menu<R>> {
    let menu = Menu::new(app)?;
    for slot in registry.slots() {
        match slot {
            Slot::Item(e) => {
                menu.append(&MenuItem::with_id(app, e.id, e.label, true, None::<&str>)?)?
            }
            Slot::Separator => menu.append(&PredefinedMenuItem::separator(app)?)?,
        }
    }
    Ok(menu)
}

/// Create the tray icon. Windows: left-click opens Pluto, right-click shows the menu.
/// macOS: click shows the menu.
pub fn setup_tray<R: Runtime>(
    app: &AppHandle<R>,
    registry: &MenuRegistry,
    on_quit: impl Fn(&AppHandle<R>) + Send + Sync + 'static,
) -> tauri::Result<()> {
    let menu = build_menu(app, registry)?;
    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("Pluto")
        .menu(&menu)
        .show_menu_on_left_click(cfg!(target_os = "macos"))
        .on_menu_event(move |app, event| match event.id.as_ref() {
            ID_OPEN => {
                show_main(app);
            }
            ID_QUIT => on_quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                if cfg!(not(target_os = "macos")) {
                    show_main(tray.app_handle());
                }
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

/// A command for the dashboard sent while it was being built again: the new page asks for it
/// once it has loaded (`main_pending_command`), so nothing is lost.
#[derive(Default)]
pub struct PendingCommand(pub std::sync::Mutex<Option<String>>);

/// The page takes the command that was waiting for it, if any.
#[tauri::command]
pub fn main_pending_command(pending: tauri::State<'_, PendingCommand>) -> Option<String> {
    pending
        .0
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .take()
}

/// Show, unminimize and focus the main window, building it again if it was put away (the
/// dashboard is closed for real when hidden, to free its memory; owner 2026-12-03).
/// Returns `true` when the window is being built, so its page has not loaded yet.
///
/// Building happens on a separate task, never here: this is called from synchronous commands,
/// menus, the tray and shortcuts, all on the main thread, and building a window there freezes the
/// whole app on Windows (WebView2 waits for the thread that is waiting for it). That froze the
/// pet's clicks, right-click and quick controls after the dashboard had been closed
/// (owner 2026-12-04).
pub fn show_main<R: Runtime>(app: &AppHandle<R>) -> bool {
    if let Some(window) = app.get_webview_window("main") {
        front(&window);
        return false;
    }
    // Only one rebuild at a time: a double click must not build two dashboards.
    if BUILDING.swap(true, std::sync::atomic::Ordering::SeqCst) {
        return true;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let _building = Building;
        let built = app
            .config()
            .app
            .windows
            .iter()
            .find(|w| w.label == "main")
            .cloned()
            .map(|conf| {
                tauri::WebviewWindowBuilder::from_config(&app, &conf).and_then(|b| b.build())
            });
        match built {
            Some(Ok(w)) => {
                crate::register_own_windows(&app);
                front(&w);
            }
            Some(Err(e)) => tracing::warn!(error = %e, "couldn't open the dashboard again"),
            None => tracing::warn!("no main window in the config"),
        }
    });
    true
}

/// Clears [`BUILDING`] however the rebuild ends, so a panic can't keep the dashboard shut.
struct Building;

impl Drop for Building {
    fn drop(&mut self) {
        BUILDING.store(false, std::sync::atomic::Ordering::SeqCst);
    }
}

/// A rebuild of the dashboard is under way.
static BUILDING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn front<R: Runtime>(window: &tauri::WebviewWindow<R>) {
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

/// Put the dashboard away: remember its size and place, then close it for real so the memory
/// its page used goes back to the computer. It is built again when opened (about a second).
pub fn close_main<R: Runtime>(app: &AppHandle<R>) {
    use tauri_plugin_window_state::AppHandleExt;
    if let Some(main) = app.get_webview_window("main") {
        let _ = app.save_window_state(crate::window_state_flags());
        let _ = main.destroy();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Building a window on the main thread freezes Pluto on Windows (owner 2026-12-04: after
    /// closing the dashboard, a click on the pet froze clicks, right-click and quick controls).
    /// Guard: no synchronous command builds a window, and `show_main` builds on its own task.
    #[test]
    fn no_window_is_built_on_the_main_thread() {
        let src = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
        for entry in std::fs::read_dir(&src).unwrap() {
            let path = entry.unwrap().path();
            let text = std::fs::read_to_string(&path).unwrap();
            for (at, _) in text.match_indices("#[tauri::command]") {
                // Only real attributes at the start of a line, not this test's own strings.
                let line_start = text[..at].rfind('\n').map_or(0, |n| n + 1);
                if !text[line_start..at].trim().is_empty() {
                    continue;
                }
                let rest = &text[at..];
                let head_end = rest.find('{').unwrap_or(rest.len());
                if rest[..head_end].contains("async fn") {
                    continue;
                }
                // The body of this synchronous command, up to its matching closing brace.
                let mut depth = 0i32;
                let mut body_end = rest.len();
                for (i, c) in rest[head_end..].char_indices() {
                    match c {
                        '{' => depth += 1,
                        '}' => {
                            depth -= 1;
                            if depth == 0 {
                                body_end = head_end + i;
                                break;
                            }
                        }
                        _ => {}
                    }
                }
                let body = &rest[head_end..body_end];
                let name = rest[..head_end]
                    .lines()
                    .find(|l| l.contains("fn "))
                    .unwrap_or("")
                    .trim()
                    .to_owned();
                assert!(
                    ![
                        "WebviewWindowBuilder",
                        "show_main(",
                        "bring_forward",
                        "AttachThreadInput"
                    ]
                    .iter()
                    .any(|bad| body.contains(bad)),
                    "{}: synchronous command builds a window or waits on another app: {name}",
                    path.display()
                );
            }
        }
        let tray = std::fs::read_to_string(src.join("tray.rs")).unwrap();
        let show =
            &tray[tray.find("pub fn show_main").unwrap()..tray.find("static BUILDING").unwrap()];
        assert!(
            show.contains("async_runtime::spawn"),
            "show_main must build the dashboard on its own task"
        );
    }

    fn entry(id: &'static str, group: Group, order: u8) -> Entry {
        Entry {
            id,
            label: id.into(),
            group,
            order,
        }
    }

    fn ids(slots: &[Slot]) -> Vec<&str> {
        slots
            .iter()
            .map(|s| match s {
                Slot::Item(e) => e.id,
                Slot::Separator => "-",
            })
            .collect()
    }

    #[test]
    fn base_menu_is_open_pet_quit_with_separators() {
        assert_eq!(
            ids(&MenuRegistry::base().slots()),
            ["open", "-", ID_PET, ID_PET_BACK, "-", "quit"]
        );
    }

    #[test]
    fn registered_items_are_ordered_by_group_then_order() {
        let mut r = MenuRegistry::base();
        r.register(entry("new_task", Group::Create, 1));
        r.register(entry("new_note", Group::Create, 0));
        r.register(entry("settings", Group::Settings, 0));
        r.register(entry("pet", Group::Pet, 0));
        assert_eq!(
            ids(&r.slots()),
            [
                "open",
                "-",
                "new_note",
                "new_task",
                "-",
                ID_PET,
                "pet",
                ID_PET_BACK,
                "-",
                "settings",
                "-",
                "quit"
            ]
        );
    }

    #[test]
    fn unregistered_groups_leave_no_stray_separators() {
        let mut r = MenuRegistry::default();
        r.register(entry("quit", Group::Quit, 0));
        assert_eq!(ids(&r.slots()), ["quit"]);
        assert!(MenuRegistry::default().slots().is_empty());
    }

    #[test]
    fn registering_the_same_id_replaces_it() {
        let mut r = MenuRegistry::base();
        r.register(Entry {
            label: "Quit now".into(),
            ..entry("quit", Group::Quit, 0)
        });
        let slots = r.slots();
        assert_eq!(slots.len(), 6);
        assert!(matches!(&slots[5], Slot::Item(e) if e.label == "Quit now"));
    }
}
