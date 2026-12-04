//! Quick controls (P5b item 6, first part): the computer's speaker volume and mute, read and set
//! from the System tile, plus the microphone mute button. Windows: Core Audio on the default
//! speakers; macOS: AppleScript volume settings; Linux: `pactl`. Wi-Fi, Bluetooth, brightness and
//! power plan are not built yet.

use pluto_core::error::{AppError, Result};
use serde::Serialize;
use tauri::AppHandle;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Volume {
    /// 0 to 100.
    pub level: u8,
    pub muted: bool,
}

fn fail(e: String) -> AppError {
    AppError::io(e)
}

async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> std::result::Result<T, String> + Send + 'static,
) -> Result<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .unwrap_or_else(|_| Err("Pluto couldn't reach the speakers.".to_owned()))
        .map_err(fail)
}

#[tauri::command]
pub async fn volume_get() -> Result<Volume> {
    blocking(read).await
}

#[tauri::command]
pub async fn volume_set(level: u8) -> Result<Volume> {
    let level = level.min(100);
    blocking(move || {
        set_level(level)?;
        read()
    })
    .await
}

#[tauri::command]
pub async fn volume_mute(muted: bool) -> Result<Volume> {
    blocking(move || {
        set_muted(muted)?;
        read()
    })
    .await
}

#[tauri::command]
pub fn mic_toggle(app: AppHandle) {
    crate::mic::toggle(&app);
}

/// 0.0..=1.0 from the system to a whole percent.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn percent(scalar: f32) -> u8 {
    (scalar.clamp(0.0, 1.0) * 100.0).round() as u8
}

#[cfg(windows)]
fn endpoint(
) -> std::result::Result<windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume, String> {
    use windows::Win32::Media::Audio::{
        eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
    };
    let fail = |_| "No speakers found.".to_owned();
    // SAFETY: plain COM calls on this blocking thread; interfaces are released on drop.
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let devices: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(fail)?;
        let out = devices
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .map_err(fail)?;
        out.Activate(CLSCTX_ALL, None).map_err(fail)
    }
}

#[cfg(windows)]
fn read() -> std::result::Result<Volume, String> {
    let v = endpoint()?;
    let fail = |_| "Pluto couldn't read the volume.".to_owned();
    // SAFETY: see `endpoint`.
    unsafe {
        Ok(Volume {
            level: percent(v.GetMasterVolumeLevelScalar().map_err(fail)?),
            muted: v.GetMute().map_err(fail)?.as_bool(),
        })
    }
}

#[cfg(windows)]
fn set_level(level: u8) -> std::result::Result<(), String> {
    let v = endpoint()?;
    // SAFETY: see `endpoint`.
    unsafe { v.SetMasterVolumeLevelScalar(f32::from(level) / 100.0, std::ptr::null()) }
        .map_err(|_| "Pluto couldn't change the volume.".to_owned())
}

#[cfg(windows)]
fn set_muted(muted: bool) -> std::result::Result<(), String> {
    let v = endpoint()?;
    // SAFETY: see `endpoint`.
    unsafe { v.SetMute(muted, std::ptr::null()) }
        .map_err(|_| "Pluto couldn't mute the speakers.".to_owned())
}

#[cfg(target_os = "macos")]
fn osa(script: &str) -> std::result::Result<String, String> {
    let out = std::process::Command::new("/usr/bin/osascript")
        .args(["-e", script])
        .output()
        .map_err(|_| "Pluto couldn't reach the speakers.".to_owned())?;
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_owned())
}

#[cfg(target_os = "macos")]
fn read() -> std::result::Result<Volume, String> {
    let level = osa("output volume of (get volume settings)")?
        .parse()
        .unwrap_or(0);
    let muted = osa("output muted of (get volume settings)")? == "true";
    Ok(Volume { level, muted })
}

#[cfg(target_os = "macos")]
fn set_level(level: u8) -> std::result::Result<(), String> {
    osa(&format!("set volume output volume {level}")).map(|_| ())
}

#[cfg(target_os = "macos")]
fn set_muted(muted: bool) -> std::result::Result<(), String> {
    osa(&format!("set volume output muted {muted}")).map(|_| ())
}

#[cfg(not(any(windows, target_os = "macos")))]
fn pactl(args: &[&str]) -> std::result::Result<String, String> {
    let out = std::process::Command::new("pactl")
        .args(args)
        .output()
        .map_err(|_| "Volume needs PulseAudio or PipeWire (pactl).".to_owned())?;
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

#[cfg(not(any(windows, target_os = "macos")))]
fn read() -> std::result::Result<Volume, String> {
    let level = parse_pactl_volume(&pactl(&["get-sink-volume", "@DEFAULT_SINK@"])?).unwrap_or(0);
    let muted = crate::mic::parse_pactl(&pactl(&["get-sink-mute", "@DEFAULT_SINK@"])?);
    Ok(Volume { level, muted })
}

#[cfg(not(any(windows, target_os = "macos")))]
fn set_level(level: u8) -> std::result::Result<(), String> {
    pactl(&["set-sink-volume", "@DEFAULT_SINK@", &format!("{level}%")]).map(|_| ())
}

#[cfg(not(any(windows, target_os = "macos")))]
fn set_muted(muted: bool) -> std::result::Result<(), String> {
    pactl(&[
        "set-sink-mute",
        "@DEFAULT_SINK@",
        if muted { "1" } else { "0" },
    ])
    .map(|_| ())
}

/// `pactl get-sink-volume` prints "Volume: front-left: 42000 /  64% / ...": the first percent.
#[cfg_attr(any(windows, target_os = "macos"), allow(dead_code))]
pub fn parse_pactl_volume(out: &str) -> Option<u8> {
    let i = out.find('%')?;
    let digits: String = out[..i]
        .chars()
        .rev()
        .take_while(char::is_ascii_digit)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();
    digits.parse::<u16>().ok().map(|v| v.min(100) as u8)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn percents_and_pactl() {
        assert_eq!(percent(0.644), 64);
        assert_eq!(percent(1.5), 100);
        assert_eq!(percent(-1.0), 0);
        assert_eq!(
            parse_pactl_volume(
                "Volume: front-left: 42000 /  64% / -11 dB,   front-right: 42000 /  64%"
            ),
            Some(64)
        );
        assert_eq!(parse_pactl_volume("Volume: 120%"), Some(100));
        assert_eq!(parse_pactl_volume("nothing"), None);
    }
}
