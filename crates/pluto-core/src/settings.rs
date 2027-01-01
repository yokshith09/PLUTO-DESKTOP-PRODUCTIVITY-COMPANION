//! Settings schema, defaults, and validation (F0-07).
//!
//! All settings live in the DB (settings table). Defaults are hardcoded here in Rust;
//! a missing key always returns its default. Type and range validation happens on set.

use crate::error::{AppError, Result};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;

/// The colours the app can wear (U-10, owner 2026-11-03: at most five, Periwinkle by default).
pub const COLOURS: [&str; 5] = ["periwinkle", "indigo", "ultraviolet", "amethyst", "copper"];

/// How many apps the "do not track" list can hold, and the longest name in it.
pub const EXCLUDE_APPS_MAX: usize = 200;
pub const EXCLUDE_APP_LEN_MAX: usize = 100;

/// All settings keys, grouped by section (TRD §3.1).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SettingsKey {
    // general
    #[serde(rename = "general.autostart")]
    GeneralAutostart,
    #[serde(rename = "general.theme")]
    GeneralTheme,
    #[serde(rename = "general.font_size")]
    GeneralFontSize,
    /// The accent colour of the whole app (U-10): periwinkle, indigo, ultraviolet, amethyst or copper.
    #[serde(rename = "general.colour")]
    GeneralColour,

    // pet
    #[serde(rename = "pet.visible")]
    PetVisible,
    #[serde(rename = "pet.size")]
    PetSize,
    #[serde(rename = "pet.opacity")]
    PetOpacity,
    #[serde(rename = "pet.always_on_top")]
    PetAlwaysOnTop,
    /// The pet types along while you type anywhere. Off by default: it needs a system-wide
    /// key-press counter (never which key) and, on macOS, the Input Monitoring permission.
    #[serde(rename = "pet.typing")]
    PetTyping,
    /// Hovering the pet opens the card with today at a glance (FR-110). Off: the same facts
    /// come as a short bubble instead.
    #[serde(rename = "pet.hover_card")]
    PetHoverCard,
    /// Get out of the way while another app is full screen: a game, a film, a presentation or a
    /// shared screen (owner 2026-10-28). On by default.
    #[serde(rename = "pet.hide_fullscreen")]
    PetHideFullscreen,
    /// Play/pause/next buttons under the pet (owner 2026-10-26); off until the user turns them on.
    #[serde(rename = "pet.media")]
    PetMedia,
    /// The pet follows the mouse pointer around the screen, small and just beside it (owner
    /// 2026-11-24). Off by default.
    #[serde(rename = "pet.follow_pointer")]
    PetFollowPointer,
    /// Let go of the pet while moving it fast and it slides on and bounces off the edges (FR-60).
    /// On by default; off, it stays exactly where you let go.
    #[serde(rename = "pet.throw")]
    PetThrow,
    /// Now and then the pet strolls a little to either side of its spot (FR-60). Off by default.
    #[serde(rename = "pet.wander")]
    PetWander,
    /// The installed pet pack shown instead of the built-in bear (FR-63); null = the bear.
    #[serde(rename = "pet.pack")]
    PetPack,

    // mcp
    /// AI assistants on this PC may connect to Pluto (P4, `MCP_PLAN.md`). Off by default; off
    /// closes the private pipe and deletes its token.
    #[serde(rename = "mcp.enabled")]
    McpEnabled,
    /// During a focus session, assistants' pet messages wait until it ends (owner 2026-11-02).
    /// Off by default.
    #[serde(rename = "mcp.focus_guard")]
    McpFocusGuard,

    // shortcuts (F1-24 registers these)
    #[serde(rename = "shortcuts.global_open")]
    ShortcutsGlobalOpen,
    #[serde(rename = "shortcuts.global_new_note")]
    ShortcutsGlobalNewNote,
    #[serde(rename = "shortcuts.global_new_task")]
    ShortcutsGlobalNewTask,
    /// Show or hide the pet from any app (FR-48). Null = off, the default.
    #[serde(rename = "shortcuts.global_pet")]
    ShortcutsGlobalPet,
    /// Quick Actions, the command bar, from any app (P5 item 1). Null = the default
    /// (`CmdOrCtrl+Shift+Space`, in the shell).
    #[serde(rename = "shortcuts.global_quick")]
    ShortcutsGlobalQuick,
    /// Mute or unmute the microphone from any app (P5b item 7). Null = off (no default: common
    /// meeting apps already use Ctrl+Shift+M).
    #[serde(rename = "shortcuts.global_mic")]
    ShortcutsGlobalMic,

    // tracking (opt-in; Phase 2 pulled forward)
    #[serde(rename = "tracking.apps")]
    TrackingApps,
    #[serde(rename = "tracking.exclude_apps")]
    TrackingExcludeApps,
    /// Website time read from the browser's address bar (domain only). Off by default; only
    /// counts while `tracking.apps` is on too.
    #[serde(rename = "tracking.sites")]
    TrackingSites,
    /// macOS: also read Safari. Off by default because Safari can't say whether a window is
    /// private, so a private window's site would be counted too (owner asked for Safari).
    #[serde(rename = "tracking.safari")]
    TrackingSafari,

    // updates (FR-36)
    /// Ask GitHub once a day whether there is a newer Pluto. On by default; it does nothing in a
    /// build without an update key.
    #[serde(rename = "updates.check")]
    UpdatesCheck,
    /// Download a newer version as soon as it is found. Off: Pluto asks first. It never restarts
    /// by itself either way.
    #[serde(rename = "updates.auto_download")]
    UpdatesAutoDownload,

    // advanced
    #[serde(rename = "advanced.log_level")]
    AdvancedLogLevel,
}

/// A global shortcut as stored: `Mod+…+Key`, e.g. `CmdOrCtrl+Shift+L`. It needs Ctrl, Alt, Cmd
/// or CmdOrCtrl (Shift alone would steal ordinary typing), each modifier once, and one key:
/// a letter, a digit or F1–F24.
pub fn shortcut_is_valid(combo: &str) -> bool {
    let parts: Vec<&str> = combo.split('+').map(str::trim).collect();
    let Some((key, mods)) = parts.split_last() else {
        return false;
    };
    let key_ok = *key == "Space"
        || (key.len() == 1 && key.chars().all(|c| c.is_ascii_alphanumeric()))
        || key
            .strip_prefix('F')
            .and_then(|n| n.parse::<u8>().ok())
            .is_some_and(|n| (1..=24).contains(&n));
    let mut seen: Vec<&str> = Vec::new();
    for m in mods {
        let m = match *m {
            "CmdOrCtrl" | "CommandOrControl" => "CmdOrCtrl",
            "Ctrl" | "Control" => "Ctrl",
            "Cmd" | "Command" | "Super" => "Cmd",
            "Alt" | "Option" => "Alt",
            "Shift" => "Shift",
            _ => return false,
        };
        if seen.contains(&m) {
            return false;
        }
        seen.push(m);
    }
    key_ok && seen.iter().any(|m| *m != "Shift")
}

impl SettingsKey {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::GeneralAutostart => "general.autostart",
            Self::GeneralTheme => "general.theme",
            Self::GeneralFontSize => "general.font_size",
            Self::GeneralColour => "general.colour",
            Self::PetVisible => "pet.visible",
            Self::PetSize => "pet.size",
            Self::PetOpacity => "pet.opacity",
            Self::PetAlwaysOnTop => "pet.always_on_top",
            Self::PetTyping => "pet.typing",
            Self::PetHoverCard => "pet.hover_card",
            Self::PetHideFullscreen => "pet.hide_fullscreen",
            Self::McpEnabled => "mcp.enabled",
            Self::McpFocusGuard => "mcp.focus_guard",
            Self::PetMedia => "pet.media",
            Self::PetFollowPointer => "pet.follow_pointer",
            Self::PetThrow => "pet.throw",
            Self::PetWander => "pet.wander",
            Self::PetPack => "pet.pack",
            Self::ShortcutsGlobalOpen => "shortcuts.global_open",
            Self::ShortcutsGlobalNewNote => "shortcuts.global_new_note",
            Self::ShortcutsGlobalNewTask => "shortcuts.global_new_task",
            Self::ShortcutsGlobalPet => "shortcuts.global_pet",
            Self::ShortcutsGlobalQuick => "shortcuts.global_quick",
            Self::ShortcutsGlobalMic => "shortcuts.global_mic",
            Self::TrackingApps => "tracking.apps",
            Self::TrackingExcludeApps => "tracking.exclude_apps",
            Self::TrackingSites => "tracking.sites",
            Self::TrackingSafari => "tracking.safari",
            Self::UpdatesCheck => "updates.check",
            Self::UpdatesAutoDownload => "updates.auto_download",
            Self::AdvancedLogLevel => "advanced.log_level",
        }
    }

    /// Parse a key string; None if not recognized.
    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "general.autostart" => Some(Self::GeneralAutostart),
            "general.theme" => Some(Self::GeneralTheme),
            "general.font_size" => Some(Self::GeneralFontSize),
            "general.colour" => Some(Self::GeneralColour),
            "pet.visible" => Some(Self::PetVisible),
            "pet.size" => Some(Self::PetSize),
            "pet.opacity" => Some(Self::PetOpacity),
            "pet.always_on_top" => Some(Self::PetAlwaysOnTop),
            "pet.typing" => Some(Self::PetTyping),
            "pet.hover_card" => Some(Self::PetHoverCard),
            "pet.hide_fullscreen" => Some(Self::PetHideFullscreen),
            "mcp.enabled" => Some(Self::McpEnabled),
            "mcp.focus_guard" => Some(Self::McpFocusGuard),
            "pet.media" => Some(Self::PetMedia),
            "pet.follow_pointer" => Some(Self::PetFollowPointer),
            "pet.throw" => Some(Self::PetThrow),
            "pet.wander" => Some(Self::PetWander),
            "pet.pack" => Some(Self::PetPack),
            "shortcuts.global_open" => Some(Self::ShortcutsGlobalOpen),
            "shortcuts.global_new_note" => Some(Self::ShortcutsGlobalNewNote),
            "shortcuts.global_new_task" => Some(Self::ShortcutsGlobalNewTask),
            "shortcuts.global_pet" => Some(Self::ShortcutsGlobalPet),
            "shortcuts.global_quick" => Some(Self::ShortcutsGlobalQuick),
            "shortcuts.global_mic" => Some(Self::ShortcutsGlobalMic),
            "tracking.apps" => Some(Self::TrackingApps),
            "tracking.exclude_apps" => Some(Self::TrackingExcludeApps),
            "tracking.sites" => Some(Self::TrackingSites),
            "tracking.safari" => Some(Self::TrackingSafari),
            "updates.check" => Some(Self::UpdatesCheck),
            "updates.auto_download" => Some(Self::UpdatesAutoDownload),
            "advanced.log_level" => Some(Self::AdvancedLogLevel),
            _ => None,
        }
    }

    /// Default value for this key.
    pub fn default_value(&self) -> Value {
        match self {
            Self::GeneralAutostart => json!(false),
            Self::GeneralTheme => json!("system"),
            Self::GeneralFontSize => json!("M"),
            Self::GeneralColour => json!("periwinkle"),
            Self::PetVisible => json!(true),
            Self::PetSize => json!("M"),
            Self::PetOpacity => json!(100),
            Self::PetAlwaysOnTop => json!(true),
            Self::PetTyping => json!(false),
            Self::PetHoverCard => json!(true),
            Self::PetHideFullscreen => json!(true),
            Self::McpEnabled => json!(false),
            Self::McpFocusGuard => json!(false),
            Self::PetMedia => json!(false),
            Self::PetFollowPointer => json!(false),
            Self::PetThrow => json!(true),
            Self::PetWander => json!(false),
            Self::PetPack => json!(null),
            Self::ShortcutsGlobalOpen => json!(null),
            Self::ShortcutsGlobalNewNote => json!(null),
            Self::ShortcutsGlobalNewTask => json!(null),
            Self::ShortcutsGlobalPet => json!(null),
            Self::ShortcutsGlobalQuick => json!(null),
            Self::ShortcutsGlobalMic => json!(null),
            Self::TrackingApps => json!(false),
            Self::TrackingExcludeApps => json!([]),
            Self::TrackingSites => json!(false),
            Self::TrackingSafari => json!(false),
            Self::UpdatesCheck => json!(true),
            Self::UpdatesAutoDownload => json!(false),
            Self::AdvancedLogLevel => json!("info"),
        }
    }

    /// Validate a value for this key; returns error if invalid.
    pub fn validate(&self, value: &Value) -> Result<()> {
        match self {
            Self::GeneralAutostart
            | Self::PetVisible
            | Self::PetAlwaysOnTop
            | Self::PetTyping
            | Self::PetHoverCard
            | Self::PetHideFullscreen
            | Self::McpEnabled
            | Self::McpFocusGuard
            | Self::PetMedia
            | Self::PetFollowPointer
            | Self::PetThrow
            | Self::PetWander
            | Self::TrackingApps
            | Self::TrackingSites
            | Self::TrackingSafari
            | Self::UpdatesCheck
            | Self::UpdatesAutoDownload => {
                if !value.is_boolean() {
                    return Err(AppError::validation(self.as_str(), "must be a boolean"));
                }
            }
            Self::PetPack => {
                let ok = value.is_null() || value.as_str().is_some_and(crate::pets::id_is_valid);
                if !ok {
                    return Err(AppError::validation(
                        self.as_str(),
                        "must be null or a pet id",
                    ));
                }
            }
            Self::GeneralTheme => {
                let s = value
                    .as_str()
                    .ok_or_else(|| AppError::validation(self.as_str(), "must be a string"))?;
                if !["light", "dark", "system"].contains(&s) {
                    return Err(AppError::validation(
                        self.as_str(),
                        "must be 'light', 'dark', or 'system'",
                    ));
                }
            }
            Self::GeneralFontSize => {
                let s = value
                    .as_str()
                    .ok_or_else(|| AppError::validation(self.as_str(), "must be a string"))?;
                if !["S", "M", "L"].contains(&s) {
                    return Err(AppError::validation(
                        self.as_str(),
                        "must be 'S', 'M', or 'L'",
                    ));
                }
            }
            Self::GeneralColour => {
                let s = value
                    .as_str()
                    .ok_or_else(|| AppError::validation(self.as_str(), "must be a string"))?;
                if !COLOURS.contains(&s) {
                    return Err(AppError::validation(
                        self.as_str(),
                        "must be 'periwinkle', 'indigo', 'ultraviolet', 'amethyst' or 'copper'",
                    ));
                }
            }
            Self::PetSize => {
                let s = value
                    .as_str()
                    .ok_or_else(|| AppError::validation(self.as_str(), "must be a string"))?;
                if !["S", "M", "L"].contains(&s) {
                    return Err(AppError::validation(
                        self.as_str(),
                        "must be 'S', 'M', or 'L'",
                    ));
                }
            }
            Self::PetOpacity => {
                let n = value
                    .as_u64()
                    .ok_or_else(|| AppError::validation(self.as_str(), "must be a number"))?;
                if n > 100 {
                    return Err(AppError::validation(self.as_str(), "must be 0–100"));
                }
            }
            Self::ShortcutsGlobalOpen
            | Self::ShortcutsGlobalNewNote
            | Self::ShortcutsGlobalNewTask
            | Self::ShortcutsGlobalPet
            | Self::ShortcutsGlobalQuick
            | Self::ShortcutsGlobalMic => {
                if value.is_null() {
                    return Ok(());
                }
                let combo = value.as_str().ok_or_else(|| {
                    AppError::validation(self.as_str(), "must be null or a string")
                })?;
                if !shortcut_is_valid(combo) {
                    return Err(AppError::validation(
                        self.as_str(),
                        "Use Ctrl, Alt or Cmd with a letter, digit or F-key, e.g. CmdOrCtrl+Shift+L.",
                    ));
                }
            }
            Self::TrackingExcludeApps => {
                let items = value.as_array().ok_or_else(|| {
                    AppError::validation(self.as_str(), "must be a list of app names")
                })?;
                if items.len() > EXCLUDE_APPS_MAX {
                    return Err(AppError::validation(
                        self.as_str(),
                        format!("can hold at most {EXCLUDE_APPS_MAX} apps"),
                    ));
                }
                for item in items {
                    let name = item.as_str().ok_or_else(|| {
                        AppError::validation(self.as_str(), "every app must be text")
                    })?;
                    if name.trim().is_empty() || name.chars().count() > EXCLUDE_APP_LEN_MAX {
                        return Err(AppError::validation(
                            self.as_str(),
                            format!("each app name must be 1-{EXCLUDE_APP_LEN_MAX} characters"),
                        ));
                    }
                }
            }
            Self::AdvancedLogLevel => {
                let s = value
                    .as_str()
                    .ok_or_else(|| AppError::validation(self.as_str(), "must be a string"))?;
                if !["trace", "debug", "info", "warn", "error"].contains(&s) {
                    return Err(AppError::validation(
                        self.as_str(),
                        "must be 'trace', 'debug', 'info', 'warn', or 'error'",
                    ));
                }
            }
        }
        Ok(())
    }
}

/// Get the default value for a key by string; None if key is not recognized.
pub fn default_for(key: &str) -> Option<Value> {
    SettingsKey::parse(key).map(|k| k.default_value())
}

/// Validate a key-value pair; None if valid, Some(AppError) if not.
pub fn validate(key: &str, value: &Value) -> Option<AppError> {
    let k = SettingsKey::parse(key)?;
    k.validate(value).err()
}

/// All defaults as a map.
pub fn all_defaults() -> BTreeMap<String, Value> {
    [
        SettingsKey::GeneralAutostart,
        SettingsKey::GeneralTheme,
        SettingsKey::GeneralFontSize,
        SettingsKey::GeneralColour,
        SettingsKey::PetVisible,
        SettingsKey::PetSize,
        SettingsKey::PetOpacity,
        SettingsKey::PetAlwaysOnTop,
        SettingsKey::PetTyping,
        SettingsKey::PetHoverCard,
        SettingsKey::PetHideFullscreen,
        SettingsKey::PetMedia,
        SettingsKey::PetFollowPointer,
        SettingsKey::PetThrow,
        SettingsKey::PetWander,
        SettingsKey::PetPack,
        SettingsKey::McpEnabled,
        SettingsKey::McpFocusGuard,
        SettingsKey::ShortcutsGlobalOpen,
        SettingsKey::ShortcutsGlobalNewNote,
        SettingsKey::ShortcutsGlobalNewTask,
        SettingsKey::ShortcutsGlobalPet,
        SettingsKey::ShortcutsGlobalQuick,
        SettingsKey::ShortcutsGlobalMic,
        SettingsKey::TrackingApps,
        SettingsKey::TrackingExcludeApps,
        SettingsKey::TrackingSites,
        SettingsKey::TrackingSafari,
        SettingsKey::UpdatesCheck,
        SettingsKey::UpdatesAutoDownload,
        SettingsKey::AdvancedLogLevel,
    ]
    .iter()
    .map(|k| (k.as_str().to_string(), k.default_value()))
    .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shortcuts_need_a_real_modifier_and_one_key() {
        for ok in [
            "CmdOrCtrl+Shift+L",
            "Alt+F4",
            "Ctrl+Alt+9",
            "Cmd+K",
            "CommandOrControl+Shift+F12",
            "CmdOrCtrl+Shift+Space",
        ] {
            assert!(shortcut_is_valid(ok), "{ok}");
        }
        for bad in [
            "",
            "L",
            "Shift+L",
            "CmdOrCtrl+",
            "CmdOrCtrl+Ctrl+Ctrl+L",
            "Ctrl+Ctrl+L",
            "Ctrl+LL",
            "Hyper+L",
            "Ctrl+F25",
            "Ctrl+Shift",
            "Shift+Space",
            "Ctrl+space",
        ] {
            assert!(!shortcut_is_valid(bad), "{bad}");
        }
        assert!(SettingsKey::ShortcutsGlobalOpen
            .validate(&serde_json::json!("Shift+L"))
            .is_err());
        assert!(SettingsKey::ShortcutsGlobalOpen
            .validate(&serde_json::json!(null))
            .is_ok());
    }
    use crate::error::ErrorCode;

    #[test]
    fn all_defaults_exist() {
        let defaults = all_defaults();
        assert_eq!(defaults.len(), 31);
        assert_eq!(defaults["pet.throw"], json!(true));
        assert_eq!(
            defaults["pet.wander"],
            json!(false),
            "the pet stays put unless you ask it to stroll"
        );
        assert_eq!(defaults["updates.check"], json!(true));
        assert_eq!(
            defaults["updates.auto_download"],
            json!(false),
            "nothing is downloaded before you agree"
        );
        assert_eq!(
            defaults["pet.follow_pointer"],
            json!(false),
            "follow my pointer is off by default"
        );
        assert_eq!(
            defaults["general.colour"],
            json!("periwinkle"),
            "Periwinkle is the default colour"
        );
        assert_eq!(defaults["mcp.focus_guard"], json!(false));
        assert_eq!(
            defaults["mcp.enabled"],
            json!(false),
            "assistants are off until turned on"
        );
        assert_eq!(
            defaults["pet.hover_card"],
            json!(true),
            "the card on hover stays the default"
        );
        assert_eq!(
            defaults["pet.media"],
            json!(false),
            "music buttons are opt-in"
        );
        assert_eq!(
            defaults["tracking.sites"],
            json!(false),
            "site tracking is opt-in"
        );
        assert_eq!(
            defaults["tracking.apps"],
            json!(false),
            "tracking is opt-in"
        );
        assert_eq!(defaults["tracking.exclude_apps"], json!([]));
        assert_eq!(defaults["general.autostart"], json!(false));
        assert_eq!(defaults["general.theme"], json!("system"));
        assert_eq!(defaults["pet.opacity"], json!(100));
        assert_eq!(
            defaults["pet.typing"],
            json!(false),
            "typing along is opt-in"
        );
    }

    #[test]
    fn validate_boolean_fields() {
        assert!(SettingsKey::GeneralAutostart.validate(&json!(true)).is_ok());
        assert!(SettingsKey::GeneralAutostart
            .validate(&json!(false))
            .is_ok());
        assert!(SettingsKey::GeneralAutostart
            .validate(&json!("true"))
            .is_err());
    }

    #[test]
    fn validate_enum_fields() {
        assert!(SettingsKey::GeneralTheme.validate(&json!("light")).is_ok());
        assert!(SettingsKey::GeneralTheme.validate(&json!("dark")).is_ok());
        assert!(SettingsKey::GeneralTheme.validate(&json!("system")).is_ok());
        assert!(SettingsKey::GeneralTheme
            .validate(&json!("invalid"))
            .is_err());
    }

    #[test]
    fn validate_opacity_range() {
        assert!(SettingsKey::PetOpacity.validate(&json!(0)).is_ok());
        assert!(SettingsKey::PetOpacity.validate(&json!(50)).is_ok());
        assert!(SettingsKey::PetOpacity.validate(&json!(100)).is_ok());
        assert!(SettingsKey::PetOpacity.validate(&json!(101)).is_err());
        assert!(SettingsKey::PetOpacity.validate(&json!(-1)).is_err());
    }

    #[test]
    fn validate_nulls_in_shortcuts() {
        assert!(SettingsKey::ShortcutsGlobalOpen
            .validate(&json!(null))
            .is_ok());
        assert!(SettingsKey::ShortcutsGlobalOpen
            .validate(&json!("Ctrl+Shift+L"))
            .is_ok());
        assert!(SettingsKey::ShortcutsGlobalOpen
            .validate(&json!(123))
            .is_err());
    }

    #[test]
    fn the_colour_is_one_of_five_names() {
        let k = SettingsKey::GeneralColour;
        for c in COLOURS {
            assert!(k.validate(&json!(c)).is_ok(), "{c}");
        }
        assert_eq!(COLOURS.len(), 5);
        assert!(k.validate(&json!("red")).is_err());
        assert!(k.validate(&json!("#8866ff")).is_err());
        assert!(k.validate(&json!(3)).is_err());
        assert!(SettingsKey::parse("general.colour").is_some());
    }

    #[test]
    fn tracking_apps_is_a_boolean() {
        assert!(SettingsKey::TrackingApps.validate(&json!(true)).is_ok());
        assert!(SettingsKey::TrackingApps.validate(&json!("yes")).is_err());
        assert!(SettingsKey::TrackingApps.validate(&json!(null)).is_err());
    }

    #[test]
    fn exclude_apps_is_a_bounded_list_of_short_names() {
        let k = SettingsKey::TrackingExcludeApps;
        assert!(k.validate(&json!([])).is_ok());
        assert!(k.validate(&json!(["KeePass.exe", "Signal"])).is_ok());
        assert!(k.validate(&json!("KeePass.exe")).is_err());
        assert!(k.validate(&json!([1])).is_err());
        assert!(k.validate(&json!([""])).is_err());
        assert!(k.validate(&json!(["   "])).is_err());
        assert!(k.validate(&json!(["x".repeat(100)])).is_ok());
        assert!(k.validate(&json!(["x".repeat(101)])).is_err());
        let many: Vec<String> = (0..200).map(|i| format!("app{i}")).collect();
        assert!(k.validate(&json!(many)).is_ok());
        let too_many: Vec<String> = (0..201).map(|i| format!("app{i}")).collect();
        let err = k.validate(&json!(too_many)).unwrap_err();
        assert_eq!(err.field.as_deref(), Some("tracking.exclude_apps"));
    }

    #[test]
    fn error_includes_field() {
        let err = SettingsKey::GeneralTheme
            .validate(&json!("invalid"))
            .unwrap_err();
        assert_eq!(err.code, ErrorCode::Validation);
        assert_eq!(err.field.as_deref(), Some("general.theme"));
    }

    #[test]
    fn parse_valid_keys() {
        assert_eq!(
            SettingsKey::parse("general.autostart"),
            Some(SettingsKey::GeneralAutostart)
        );
        assert_eq!(
            SettingsKey::parse("pet.opacity"),
            Some(SettingsKey::PetOpacity)
        );
    }

    #[test]
    fn parse_invalid_keys() {
        assert_eq!(SettingsKey::parse("invalid.key"), None);
        assert_eq!(SettingsKey::parse(""), None);
    }
}
