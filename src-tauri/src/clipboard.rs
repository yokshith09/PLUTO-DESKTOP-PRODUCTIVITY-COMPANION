//! Clipboard history (P5b item 10; owner ok 2026-12-04). Off by default (pref
//! `ui.clipboard_history`). The last 25 text copies, kept in memory only: never written to disk,
//! gone when Pluto quits, wiped when switched off. Copies that a password manager marks as secret
//! (Windows' "don't keep in history" marks) are skipped. Windows only for now.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use pluto_core::error::{AppError, Result};
use pluto_core::settings_service::SettingsService;
use serde::Serialize;
use tauri::{AppHandle, Manager, State};

pub const PREF: &str = "ui.clipboard_history";
pub const KEEP: usize = 25;
/// Longer copies (a whole file, a log) are not kept.
pub const MAX_CHARS: usize = 20_000;
const EVERY: Duration = Duration::from_secs(1);

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Clip {
    pub id: u64,
    pub text: String,
    /// When it was copied, ms since the Unix epoch.
    pub at: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ClipList {
    /// False where Pluto can't read the clipboard yet (macOS, Linux).
    pub supported: bool,
    pub items: Vec<Clip>,
}

/// Marks on a copy that say "don't keep this". Pluto's own history skips copies that carry one
/// ([`os::read`]), and the vault puts all of them on its copies (`vault_os.rs`).
#[cfg_attr(not(windows), allow(dead_code))]
pub const SECRET_MARKS: [&str; 2] = [
    "ExcludeClipboardContentFromMonitorProcessing",
    "Clipboard Viewer Ignore",
];
/// Windows' own history (Win+V) and its cloud clipboard skip a copy whose mark holds 0.
#[cfg_attr(not(windows), allow(dead_code))]
pub const HISTORY_MARKS: [&str; 2] = ["CanIncludeInClipboardHistory", "CanUploadToCloudClipboard"];

/// Newest first, no repeats (copying again moves it to the top), at most `KEEP`.
#[derive(Default)]
pub struct History {
    items: VecDeque<Clip>,
    next: u64,
}

impl History {
    pub fn push(&mut self, text: &str, at: i64) -> bool {
        if text.trim().is_empty() || text.chars().count() > MAX_CHARS {
            return false;
        }
        self.items.retain(|c| c.text != text);
        self.next += 1;
        self.items.push_front(Clip {
            id: self.next,
            text: text.to_owned(),
            at,
        });
        self.items.truncate(KEEP);
        true
    }
    pub fn get(&self, id: u64) -> Option<&Clip> {
        self.items.iter().find(|c| c.id == id)
    }
    pub fn list(&self) -> Vec<Clip> {
        self.items.iter().cloned().collect()
    }
    pub fn clear(&mut self) {
        self.items.clear();
    }
}

/// The setting: off unless switched on.
pub fn enabled(raw: Option<&serde_json::Value>) -> bool {
    raw.and_then(serde_json::Value::as_bool).unwrap_or(false)
}

#[derive(Default)]
pub struct Clipboard(Mutex<History>);

impl Clipboard {
    fn lock(&self) -> std::sync::MutexGuard<'_, History> {
        self.0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
}

#[tauri::command]
pub fn clipboard_list(clips: State<'_, Clipboard>) -> ClipList {
    ClipList {
        supported: cfg!(windows),
        items: clips.lock().list(),
    }
}

#[tauri::command]
pub async fn clipboard_copy(clips: State<'_, Clipboard>, id: u64) -> Result<()> {
    let text = clips
        .lock()
        .get(id)
        .map(|c| c.text.clone())
        .ok_or_else(|| AppError::not_found("That copy is gone from the history."))?;
    tauri::async_runtime::spawn_blocking(move || os::write(&text))
        .await
        .unwrap_or(false)
        .then_some(())
        .ok_or_else(|| AppError::io("Pluto couldn't put that on the clipboard."))
}

#[tauri::command]
pub fn clipboard_clear(clips: State<'_, Clipboard>) {
    clips.lock().clear();
}

/// Looks once a second, only while switched on; switching off wipes the history.
pub fn start(app: AppHandle, settings: Arc<SettingsService>) {
    if !cfg!(windows) {
        return;
    }
    tauri::async_runtime::spawn(pluto_core::supervise::supervise("clipboard", move || {
        let app = app.clone();
        let settings = Arc::clone(&settings);
        async move {
            let mut seen: Option<u32> = None;
            loop {
                tokio::time::sleep(EVERY).await;
                let on = enabled(settings.get_pref(PREF).await.ok().flatten().as_ref());
                let Some(clips) = app.try_state::<Clipboard>() else {
                    continue;
                };
                if !on {
                    clips.lock().clear();
                    seen = None;
                    continue;
                }
                let now = os::sequence();
                if seen == Some(now) {
                    continue;
                }
                // The first look after switching on only notes where the clipboard is.
                let first = seen.is_none();
                seen = Some(now);
                if first {
                    continue;
                }
                if let Some(text) = tauri::async_runtime::spawn_blocking(os::read)
                    .await
                    .ok()
                    .flatten()
                {
                    clips
                        .lock()
                        .push(&text, chrono::Utc::now().timestamp_millis());
                }
            }
        }
    }));
}

#[cfg(windows)]
pub(crate) mod os {
    use windows_sys::Win32::Foundation::GlobalFree;
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardData, GetClipboardSequenceNumber,
        IsClipboardFormatAvailable, OpenClipboard, RegisterClipboardFormatW, SetClipboardData,
    };
    use windows_sys::Win32::System::Memory::{
        GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE,
    };
    const CF_UNICODETEXT: u32 = 13;

    pub fn format(name: &str) -> u32 {
        let w: Vec<u16> = name.encode_utf16().chain(std::iter::once(0)).collect();
        // SAFETY: a NUL-terminated wide string that outlives the call.
        unsafe { RegisterClipboardFormatW(w.as_ptr()) }
    }

    pub fn sequence() -> u32 {
        // SAFETY: no arguments, no state.
        unsafe { GetClipboardSequenceNumber() }
    }

    /// Text on the clipboard, unless it is marked as secret or not for history.
    pub fn read() -> Option<String> {
        // SAFETY: the clipboard is opened and always closed again; the data handle is only read
        // between GlobalLock and GlobalUnlock, up to its NUL.
        unsafe {
            if OpenClipboard(std::ptr::null_mut()) == 0 {
                return None;
            }
            let text = (|| {
                for secret in super::SECRET_MARKS {
                    if IsClipboardFormatAvailable(format(secret)) != 0 {
                        return None;
                    }
                }
                let allow = format(super::HISTORY_MARKS[0]);
                if IsClipboardFormatAvailable(allow) != 0 {
                    let h = GetClipboardData(allow);
                    let p = GlobalLock(h).cast::<u32>();
                    let ok = !p.is_null() && *p != 0;
                    GlobalUnlock(h);
                    if !ok {
                        return None;
                    }
                }
                if IsClipboardFormatAvailable(CF_UNICODETEXT) == 0 {
                    return None;
                }
                let h = GetClipboardData(CF_UNICODETEXT);
                let p = GlobalLock(h).cast::<u16>();
                if p.is_null() {
                    return None;
                }
                let mut len = 0usize;
                while *p.add(len) != 0 && len < 4 * super::MAX_CHARS {
                    len += 1;
                }
                let s = String::from_utf16_lossy(std::slice::from_raw_parts(p, len));
                GlobalUnlock(h);
                Some(s)
            })();
            CloseClipboard();
            text
        }
    }

    pub fn write(text: &str) -> bool {
        let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
        // SAFETY: the memory is sized for `wide`, filled while locked, and handed to the
        // clipboard (which then owns it); freed only if the clipboard refused it.
        unsafe {
            if OpenClipboard(std::ptr::null_mut()) == 0 {
                return false;
            }
            EmptyClipboard();
            let h = GlobalAlloc(GMEM_MOVEABLE, wide.len() * 2);
            let ok = !h.is_null() && {
                let p = GlobalLock(h).cast::<u16>();
                if p.is_null() {
                    false
                } else {
                    std::ptr::copy_nonoverlapping(wide.as_ptr(), p, wide.len());
                    GlobalUnlock(h);
                    !SetClipboardData(CF_UNICODETEXT, h).is_null()
                }
            };
            if !ok && !h.is_null() {
                GlobalFree(h);
            }
            CloseClipboard();
            ok
        }
    }
}

#[cfg(not(windows))]
mod os {
    pub fn sequence() -> u32 {
        0
    }
    pub fn read() -> Option<String> {
        None
    }
    pub fn write(_text: &str) -> bool {
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn newest_first_no_repeats_at_most_25() {
        let mut h = History::default();
        assert!(h.push("a", 1));
        assert!(h.push("b", 2));
        assert!(h.push("a", 3));
        let texts: Vec<_> = h.list().into_iter().map(|c| c.text).collect();
        assert_eq!(texts, ["a", "b"]);
        for i in 0..40 {
            h.push(&format!("x{i}"), i);
        }
        assert_eq!(h.list().len(), KEEP);
        assert_eq!(h.list()[0].text, "x39");
    }

    #[test]
    fn skips_blank_and_huge_and_clears() {
        let mut h = History::default();
        assert!(!h.push("   \n", 1));
        assert!(!h.push(&"y".repeat(MAX_CHARS + 1), 1));
        h.push("keep", 1);
        let id = h.list()[0].id;
        assert_eq!(h.get(id).map(|c| c.text.as_str()), Some("keep"));
        h.clear();
        assert!(h.list().is_empty());
    }

    #[test]
    fn off_by_default() {
        assert!(!enabled(None));
        assert!(enabled(Some(&serde_json::json!(true))));
    }
}
