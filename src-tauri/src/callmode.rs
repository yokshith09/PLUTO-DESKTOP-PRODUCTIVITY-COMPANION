//! Call mode (P5b): while the microphone is in use (a call or a meeting), the pet fades back and
//! keeps quiet except for reminders. Windows only for now: it reads the privacy settings' record of
//! which apps are using the microphone. Nothing is recorded or listened to. Pref `ui.call_mode`
//! (default on) switches it off.

use std::sync::Arc;
use std::time::Duration;

use pluto_core::settings_service::SettingsService;
use tauri::{AppHandle, Emitter};

pub const PREF: &str = "ui.call_mode";
const EVERY: Duration = Duration::from_secs(5);

/// One app's record: when it last started and last stopped using the microphone (0 = never).
/// Started and not yet stopped means it is using the microphone now.
pub fn in_call(records: &[(u64, u64)]) -> bool {
    records.iter().any(|&(start, stop)| start != 0 && stop == 0)
}

/// The setting: on unless switched off.
pub fn enabled(raw: Option<&serde_json::Value>) -> bool {
    raw.and_then(serde_json::Value::as_bool).unwrap_or(true)
}

#[cfg(windows)]
fn records() -> Vec<(u64, u64)> {
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_READ,
    };
    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }
    unsafe fn qword(key: HKEY, name: &str) -> u64 {
        let mut v: u64 = 0;
        let mut size = 8u32;
        let n = wide(name);
        let ok = RegQueryValueExW(
            key,
            n.as_ptr(),
            std::ptr::null(),
            std::ptr::null_mut(),
            (&raw mut v).cast(),
            &mut size,
        );
        if ok == 0 {
            v
        } else {
            0
        }
    }
    unsafe fn walk(path: &str, out: &mut Vec<(u64, u64)>, depth: u8) {
        let mut key: HKEY = std::ptr::null_mut();
        let p = wide(path);
        if RegOpenKeyExW(HKEY_CURRENT_USER, p.as_ptr(), 0, KEY_READ, &mut key) != 0 {
            return;
        }
        let mut i = 0u32;
        loop {
            let mut name = [0u16; 512];
            let mut len = name.len() as u32;
            let r = RegEnumKeyExW(
                key,
                i,
                name.as_mut_ptr(),
                &mut len,
                std::ptr::null(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
            );
            if r != 0 {
                break;
            }
            i += 1;
            let sub = String::from_utf16_lossy(&name[..len as usize]);
            let full = format!("{path}\\{sub}");
            if sub == "NonPackaged" && depth == 0 {
                walk(&full, out, 1);
                continue;
            }
            let mut k: HKEY = std::ptr::null_mut();
            let f = wide(&full);
            if RegOpenKeyExW(HKEY_CURRENT_USER, f.as_ptr(), 0, KEY_READ, &mut k) == 0 {
                out.push((qword(k, "LastUsedTimeStart"), qword(k, "LastUsedTimeStop")));
                RegCloseKey(k);
            }
        }
        RegCloseKey(key);
    }
    let mut out = Vec::new();
    // SAFETY: plain registry reads into local buffers; every opened key is closed.
    unsafe {
        walk(
            "Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone",
            &mut out,
            0,
        );
    }
    out
}

#[cfg(not(windows))]
fn records() -> Vec<(u64, u64)> {
    Vec::new()
}

/// Looks every few seconds and tells the pet when a call starts or ends.
pub fn start(app: AppHandle, settings: Arc<SettingsService>) {
    let was = Arc::new(std::sync::atomic::AtomicBool::new(false));
    tauri::async_runtime::spawn(pluto_core::supervise::supervise("callmode", move || {
        let app = app.clone();
        let settings = Arc::clone(&settings);
        let was = Arc::clone(&was);
        async move {
            loop {
                let on = enabled(settings.get_pref(PREF).await.ok().flatten().as_ref());
                let now = on
                    && tauri::async_runtime::spawn_blocking(|| in_call(&records()))
                        .await
                        .unwrap_or(false);
                if now != was.load(std::sync::atomic::Ordering::Relaxed) {
                    let _ = app.emit("pet://call", now);
                    was.store(now, std::sync::atomic::Ordering::Relaxed);
                }
                tokio::time::sleep(EVERY).await;
            }
        }
    }));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_started_unstopped_record_is_a_call() {
        assert!(in_call(&[(5, 9), (12, 0)]));
    }

    #[test]
    fn finished_or_never_used_is_not_a_call() {
        assert!(!in_call(&[(5, 9), (0, 0)]));
        assert!(!in_call(&[]));
    }

    #[test]
    fn on_unless_switched_off() {
        assert!(enabled(None));
        assert!(enabled(Some(&serde_json::json!(true))));
        assert!(!enabled(Some(&serde_json::json!(false))));
        assert!(enabled(Some(&serde_json::json!("x"))));
    }
}
