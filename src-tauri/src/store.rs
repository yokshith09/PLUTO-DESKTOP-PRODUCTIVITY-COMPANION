//! Pluto as a Microsoft Store package (MSIX), `desktop-pet-docs/MICROSOFT_STORE.md`.
//!
//! The Store copy and the website copy are the same program. This module asks Windows, while
//! running, whether the program was installed as a package, and holds what is different then:
//!
//! * **Its own data folder.** Windows gives a package a private copy of parts of AppData and
//!   deletes it when the package is removed. The database goes in the package's `LocalState`,
//!   the one folder that is the same seen from inside and outside.
//! * **A program path that survives an update.** The installed folder's name holds the version, so
//!   assistants get the package's *alias* ([`ALIAS`]), which never changes.
//! * **Opening at login**, through the package's start-up task: a Run key written by a package is
//!   private, and Windows never sees it.
//! * **Notifications** in the package's own name.
//!
//! The names below are also in the package's manifest (`scripts/store/package.mjs`); a test
//! there compares them.

#[cfg(any(windows, test))]
use std::path::Path;
use std::path::PathBuf;

/// The command Windows makes for the package, in every user's `WindowsApps` folder.
#[cfg(any(windows, test))]
const ALIAS: &str = "pluto-desktop.exe";
/// The start-up task in the package's manifest.
#[cfg(windows)]
const STARTUP_TASK: &str = "PlutoAtLogin";
/// `Pluto --store-check [file]`: what works in this package, as JSON. For the build's own test.
pub const CHECK_FLAG: &str = "--store-check";

/// The package's data folder, when `local` is the user's local AppData folder.
#[cfg(any(windows, test))]
fn data_dir_in(local: &Path, family: &str) -> PathBuf {
    local.join("Packages").join(family).join("LocalState")
}

/// The alias's full path. The one in the package's own folder can't be another app's.
#[cfg(any(windows, test))]
fn program_in(local: &Path, family: &str) -> PathBuf {
    local
        .join("Microsoft")
        .join("WindowsApps")
        .join(family)
        .join(ALIAS)
}

/// The text Windows shows, as its notification XML.
#[cfg(any(windows, test))]
fn toast_xml(title: &str, body: &str, sound: Option<&str>) -> String {
    let safe = |text: &str| {
        text.chars()
            .filter(|c| !c.is_control() || matches!(c, '\n' | '\t'))
            .collect::<String>()
            .replace('&', "&amp;")
            .replace('<', "&lt;")
            .replace('>', "&gt;")
    };
    let audio = match sound {
        Some(name) => format!(r#"<audio src="ms-winsoundevent:Notification.{name}"/>"#),
        None => r#"<audio silent="true"/>"#.into(),
    };
    format!(
        r#"<toast><visual><binding template="ToastGeneric"><text>{}</text><text>{}</text></binding></visual>{audio}</toast>"#,
        safe(title),
        safe(body)
    )
}

#[cfg(windows)]
mod win {
    use std::path::{Path, PathBuf};
    use std::sync::OnceLock;

    use windows::core::HSTRING;
    use windows::ApplicationModel::Activation::ActivationKind;
    use windows::ApplicationModel::{AppInstance, StartupTask, StartupTaskState};
    use windows::Data::Xml::Dom::XmlDocument;
    use windows::UI::Notifications::{ToastNotification, ToastNotificationManager};
    use windows_sys::Win32::Storage::Packaging::Appx::GetCurrentPackageFamilyName;

    /// The package's family name ("Publisher.Pluto_abc123"), or `None` for the website copy.
    pub fn family() -> Option<&'static str> {
        static FAMILY: OnceLock<Option<String>> = OnceLock::new();
        FAMILY
            .get_or_init(|| {
                // A family name is at most 64 characters and the closing zero.
                let mut name = [0u16; 128];
                let mut len = name.len() as u32;
                // SAFETY: `name` has room for `len` characters; Windows writes at most that many
                // and says how many, the closing zero included.
                let result = unsafe { GetCurrentPackageFamilyName(&mut len, name.as_mut_ptr()) };
                if result != 0 || len < 2 {
                    return None; // "This process has no package."
                }
                Some(String::from_utf16_lossy(&name[..len as usize - 1]))
            })
            .as_deref()
    }

    fn local() -> Option<PathBuf> {
        std::env::var_os("LOCALAPPDATA")
            .filter(|d| !d.is_empty())
            .map(PathBuf::from)
    }

    pub fn data_dir() -> Option<PathBuf> {
        Some(super::data_dir_in(&local()?, family()?))
    }

    pub fn program() -> Option<String> {
        let path = super::program_in(&local()?, family()?);
        Some(path.to_string_lossy().into_owned())
    }

    pub fn is_private(path: &Path) -> bool {
        family().is_some()
            && ["APPDATA", "LOCALAPPDATA"]
                .iter()
                .filter_map(std::env::var_os)
                .any(|root| !root.is_empty() && path.starts_with(root))
    }

    /// Windows' own objects need this once on each thread that waits for an answer.
    fn com() {
        // SAFETY: may be called again and on any thread; a thread set up another way stays so.
        unsafe {
            let _ = windows::Win32::System::Com::CoInitializeEx(
                None,
                windows::Win32::System::Com::COINIT_MULTITHREADED,
            );
        }
    }

    fn task() -> windows::core::Result<StartupTask> {
        com();
        StartupTask::GetAsync(&HSTRING::from(super::STARTUP_TASK))?.join()
    }

    fn is_on(state: StartupTaskState) -> bool {
        matches!(
            state,
            StartupTaskState::Enabled | StartupTaskState::EnabledByPolicy
        )
    }

    pub fn opens_at_login() -> bool {
        task().and_then(|t| t.State()).is_ok_and(is_on)
    }

    /// Returns what Windows made of it: somebody who switched Pluto off in Task Manager or
    /// Settings can only switch it on again there.
    pub fn set_opens_at_login(on: bool) -> Result<bool, String> {
        let set = || {
            let task = task()?;
            if on {
                task.RequestEnableAsync()?.join()
            } else {
                task.Disable()?;
                task.State()
            }
        };
        set().map(is_on).map_err(|e| e.message())
    }

    pub fn opened_by_login() -> bool {
        family().is_some()
            && AppInstance::GetActivatedEventArgs()
                .and_then(|args| args.Kind())
                .is_ok_and(|kind| kind == ActivationKind::StartupTask)
    }

    pub fn notify(title: &str, body: &str, sound: Option<&str>) -> Result<(), String> {
        let show = || {
            let xml = XmlDocument::new()?;
            xml.LoadXml(&HSTRING::from(super::toast_xml(title, body, sound)))?;
            let toast = ToastNotification::CreateToastNotification(&xml)?;
            ToastNotificationManager::CreateToastNotifier()?.Show(&toast)
        };
        show().map_err(|e: windows::core::Error| e.message())
    }
}

#[cfg(windows)]
pub use win::{
    data_dir, family, is_private, notify, opened_by_login, opens_at_login, program,
    set_opens_at_login,
};

/// Everywhere but Windows there is no Microsoft Store.
#[cfg(not(windows))]
mod none {
    use std::path::{Path, PathBuf};

    pub fn family() -> Option<&'static str> {
        None
    }
    pub fn data_dir() -> Option<PathBuf> {
        None
    }
    pub fn program() -> Option<String> {
        None
    }
    pub fn is_private(_: &Path) -> bool {
        false
    }
    pub fn opens_at_login() -> bool {
        false
    }
    pub fn set_opens_at_login(_: bool) -> Result<bool, String> {
        Err("There is no package.".into())
    }
    pub fn opened_by_login() -> bool {
        false
    }
    pub fn notify(_: &str, _: &str, _: Option<&str>) -> Result<(), String> {
        Err("There is no package.".into())
    }
}

#[cfg(not(windows))]
pub use none::{
    data_dir, family, is_private, notify, opened_by_login, opens_at_login, program,
    set_opens_at_login,
};

/// Answers [`CHECK_FLAG`]: tries each thing above for real and prints what happened. The login
/// switch is put back. With a file after the flag, that file gets a line the way Pluto writes an
/// assistant's settings, and a missing one beside it must be refused.
pub fn check(args: &[String]) -> Option<i32> {
    let at = args.iter().position(|a| a == CHECK_FLAG)?;
    let before = opens_at_login();
    let on = set_opens_at_login(true);
    let seen_on = opens_at_login();
    let off = set_opens_at_login(false);
    let seen_off = opens_at_login();
    if before {
        let _ = set_opens_at_login(true);
    }
    let file = args.get(at + 1).map(PathBuf::from);
    let report = serde_json::json!({
        "family": family(),
        "data_dir": data_dir(),
        "program": program(),
        "login": { "on": on, "seen_on": seen_on, "off": off, "seen_off": seen_off },
        "notification": notify("Pluto", "Store check", None),
        "existing_file": file.as_deref().map(|f| crate::mcp::write_safely(f, "written by Pluto").map_err(|e| e.to_string())),
        "new_file": file.as_deref().map(|f| crate::mcp::write_safely(&f.with_file_name("new.json"), "x").map_err(|e| e.to_string())),
    });
    println!("{report:#}");
    Some(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_program_that_is_not_a_package_keeps_everything_as_it_was() {
        assert_eq!(family(), None);
        assert_eq!(data_dir(), None);
        assert_eq!(program(), None);
        assert!(!opened_by_login());
        for var in ["APPDATA", "LOCALAPPDATA", "HOME"] {
            if let Some(dir) = std::env::var_os(var) {
                assert!(!is_private(&PathBuf::from(dir).join("x.json")));
            }
        }
    }

    #[test]
    fn a_packages_folder_and_command_do_not_depend_on_the_version() {
        let (local, family) = (Path::new("local"), "Someone.Pluto_8wekyb3d8bbwe");
        assert_eq!(
            data_dir_in(local, family),
            Path::new("local/Packages/Someone.Pluto_8wekyb3d8bbwe/LocalState")
        );
        assert_eq!(
            program_in(local, family),
            Path::new("local/Microsoft/WindowsApps/Someone.Pluto_8wekyb3d8bbwe/pluto-desktop.exe")
        );
    }

    #[test]
    fn a_reminders_own_text_can_not_break_its_notification() {
        let xml = toast_xml("Tea & <b>cake</b>\u{1}", "it's \"5\"", Some("Reminder"));
        assert!(xml.contains("<text>Tea &amp; &lt;b&gt;cake&lt;/b&gt;</text>"));
        assert!(xml.contains("<text>it's \"5\"</text>"));
        assert!(xml.contains("ms-winsoundevent:Notification.Reminder"));
        assert!(toast_xml("a", "b", None).contains(r#"<audio silent="true"/>"#));
    }

    #[test]
    fn only_its_own_flag_starts_the_check() {
        assert_eq!(check(&["pluto.exe".into(), "--hidden".into()]), None);
    }
}
