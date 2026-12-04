//! Mute key (P5b item 7): mute or unmute the microphone for every app at once, from a global
//! shortcut (`shortcuts.global_mic`, off until chosen) or the pet's menu. The pet says which.
//! Windows: the default communications microphone (Core Audio). macOS: input volume 0 and back.
//! Linux: PulseAudio/PipeWire `pactl`.

use serde_json::json;
use tauri::{AppHandle, Emitter, Runtime};

/// The pet's line for the new state.
pub fn line(muted: bool) -> &'static str {
    if muted {
        "Mic muted"
    } else {
        "Mic on"
    }
}

/// Flip the microphone and say the result on the pet; an error is said too, never hidden.
pub fn toggle<R: Runtime>(app: &AppHandle<R>) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let result = tauri::async_runtime::spawn_blocking(flip)
            .await
            .unwrap_or_else(|_| Err("Pluto couldn't reach the microphone.".to_owned()));
        let say = match result {
            Ok(muted) => {
                json!({ "text": line(muted), "pose": if muted { "wait" } else { "wave" }, "ms": 2500 })
            }
            Err(e) => json!({ "text": e, "pose": "worried", "ms": 5000 }),
        };
        let _ = app.emit("pet://say", say);
    });
}

#[cfg(windows)]
fn flip() -> Result<bool, String> {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eCapture, eCommunications, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
    };
    let fail = |_| "No microphone found to mute.".to_owned();
    // SAFETY: plain COM calls on this blocking thread; every interface is released on drop.
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let devices: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(fail)?;
        let mic = devices
            .GetDefaultAudioEndpoint(eCapture, eCommunications)
            .map_err(fail)?;
        let volume: IAudioEndpointVolume = mic.Activate(CLSCTX_ALL, None).map_err(fail)?;
        let muted = volume.GetMute().map_err(fail)?.as_bool();
        volume.SetMute(!muted, std::ptr::null()).map_err(fail)?;
        Ok(!muted)
    }
}

#[cfg(target_os = "macos")]
fn flip() -> Result<bool, String> {
    use std::sync::atomic::{AtomicU8, Ordering};
    // The input volume before muting, to put back (0 = none remembered).
    static BEFORE: AtomicU8 = AtomicU8::new(0);
    let osa = |script: &str| {
        std::process::Command::new("/usr/bin/osascript")
            .args(["-e", script])
            .output()
            .map_err(|_| "Pluto couldn't reach the microphone.".to_owned())
    };
    let out = osa("input volume of (get volume settings)")?;
    let now: u8 = String::from_utf8_lossy(&out.stdout)
        .trim()
        .parse()
        .unwrap_or(0);
    if now > 0 {
        BEFORE.store(now, Ordering::SeqCst);
        osa("set volume input volume 0")?;
        Ok(true)
    } else {
        let back = match BEFORE.swap(0, Ordering::SeqCst) {
            0 => 75,
            v => v,
        };
        osa(&format!("set volume input volume {back}"))?;
        Ok(false)
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
fn flip() -> Result<bool, String> {
    let run = |args: &[&str]| {
        std::process::Command::new("pactl")
            .args(args)
            .output()
            .map_err(|_| "Muting the microphone needs PulseAudio or PipeWire (pactl).".to_owned())
    };
    run(&["set-source-mute", "@DEFAULT_SOURCE@", "toggle"])?;
    let out = run(&["get-source-mute", "@DEFAULT_SOURCE@"])?;
    Ok(parse_pactl(&String::from_utf8_lossy(&out.stdout)))
}

/// `pactl get-source-mute` prints "Mute: yes" or "Mute: no".
#[cfg_attr(any(windows, target_os = "macos"), allow(dead_code))]
pub fn parse_pactl(out: &str) -> bool {
    out.trim().to_ascii_lowercase().ends_with("yes")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_which_way_and_reads_pactl() {
        assert_eq!(line(true), "Mic muted");
        assert_eq!(line(false), "Mic on");
        assert!(parse_pactl("Mute: yes\n"));
        assert!(!parse_pactl("Mute: no"));
    }
}
