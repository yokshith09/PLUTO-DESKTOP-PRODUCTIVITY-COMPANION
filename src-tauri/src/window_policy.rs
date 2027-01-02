//! Which window may call which Pluto command (security review 2026-12-04, item 4).
//!
//! Every Pluto command used to be callable from every window. The pet and note windows only load
//! Pluto's own pages (strict CSP), so this was low risk, but a bug that let unexpected content run
//! in the always-visible pet must not reach your data or your computer's settings. So the pet and
//! note windows are refused the commands that change system settings, read the clipboard, export
//! or delete data, open the diary, change assistant access or open files. Only the pet may answer
//! an assistant's question or permission request (`pet_answer`); the dashboard can't, so that
//! answer always comes from the card you see on the pet.

/// Commands only the dashboard (`main`) may call.
pub const MAIN_ONLY: &[&str] = &[
    // Clipboard.
    "clipboard_list",
    "clipboard_copy",
    "clipboard_clear",
    // Whole-data actions.
    "data_export",
    "data_import",
    "data_protection",
    "memory_tidy",
    "data_recovery_save",
    "data_delete_all",
    "settings_reset",
    "retention_apply",
    "bin_empty",
    "usage_delete",
    "note_purge",
    "reminder_purge",
    "meeting_purge",
    "classes_import",
    // Assistant access.
    "mcp_connect",
    "mcp_approvals_set",
    "mcp_disconnect",
    "mcp_perms_set",
    "mcp_undo",
    "mcp_developer",
    // Files and folders.
    "project_path_open",
    "project_path_pick",
    "folder_open",
    "pets_import",
    "pets_import_zip",
    "pets_remove",
    "dev_git_add_folder",
    "dev_git_remove_folder",
    "assistant_spend",
    // Updates: only Settings downloads or restarts.
    "update_status",
    "update_check",
    "update_download",
    "update_install",
];

/// System quick controls: the dashboard and the pet (owner 2026-12-04: Quick controls on the
/// pet's compass), never a note window.
pub const MAIN_AND_PET: &[&str] = &[
    "controls_set_wifi",
    "controls_set_bluetooth",
    "controls_set_brightness",
    "controls_set_plan",
    "volume_set",
    "volume_mute",
    "mic_toggle",
];

/// Whole groups of commands only the dashboard may call: the diary, the developer workspace
/// (setup runs programs; the vault and .env commands handle secrets), invites and the account (they send). By prefix, so a new command
/// in one of these groups is closed to the other windows from the start.
pub const MAIN_ONLY_GROUPS: &[&str] = &[
    "diary_",
    "setup_",
    "vault_",
    "credential_",
    "env_",
    "invites_",
    "account_",
];

/// Commands only the pet may call.
pub const PET_ONLY: &[&str] = &["pet_answer"];

/// Whether the window called `label` may run `command`.
pub fn allowed(label: &str, command: &str) -> bool {
    if PET_ONLY.contains(&command) {
        return label == "pet";
    }
    if MAIN_AND_PET.contains(&command) {
        return label == "main" || label == "pet";
    }
    if MAIN_ONLY_GROUPS.iter().any(|g| command.starts_with(g)) || MAIN_ONLY.contains(&command) {
        return label == "main";
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_pet_and_notes_cannot_touch_system_data_or_the_diary() {
        for cmd in [
            "clipboard_list",
            "data_export",
            "data_recovery_save",
            "diary_unlock",
            "mcp_connect",
            "setup_check",
            "vault_reveal",
            "vault_copy",
            "credential_save",
            "env_write",
            "update_install",
            "invites_status",
            "account_delete",
        ] {
            assert!(allowed("main", cmd), "{cmd}");
            assert!(!allowed("pet", cmd), "{cmd}");
            assert!(!allowed("note-123", cmd), "{cmd}");
        }
    }

    #[test]
    fn quick_controls_work_on_the_pet_but_not_in_notes() {
        for cmd in ["controls_set_wifi", "volume_set", "mic_toggle"] {
            assert!(allowed("main", cmd), "{cmd}");
            assert!(allowed("pet", cmd), "{cmd}");
            assert!(!allowed("note-1", cmd), "{cmd}");
        }
    }

    #[test]
    fn everyday_commands_work_everywhere() {
        for w in ["main", "pet", "note-1"] {
            for cmd in [
                "task_quick_add",
                "prefs_get",
                "settings_get_all",
                "launch_set_run",
                "note_update",
            ] {
                assert!(allowed(w, cmd), "{w} {cmd}");
            }
        }
    }

    #[test]
    fn only_the_pet_answers_a_permission_request() {
        assert!(allowed("pet", "pet_answer"));
        assert!(!allowed("main", "pet_answer"));
        assert!(!allowed("note-1", "pet_answer"));
    }

    #[test]
    fn unknown_windows_get_nothing_sensitive() {
        assert!(!allowed("", "data_delete_all"));
        assert!(!allowed("evil", "pet_answer"));
    }
}
