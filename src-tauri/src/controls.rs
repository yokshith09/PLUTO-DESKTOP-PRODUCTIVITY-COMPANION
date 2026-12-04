//! Quick controls part 2 (P5b item 6): Wi-Fi, Bluetooth, screen brightness and power plan, read
//! and set from the System tile. `None` means "not available on this computer", shown disabled.
//! Windows: the radio switches (Windows.Devices.Radios, same as the quick settings panel), the
//! built-in screen's brightness (WMI, laptops only; external monitors use a different method) and
//! `powercfg`. Changes return as soon as they are applied (no full re-read, which takes about a
//! second for brightness); the tile shows the change at once and re-reads in the background. macOS: Wi-Fi only (`networksetup`). Linux: Wi-Fi only (`nmcli`).

use pluto_core::error::{AppError, Result};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Plan {
    Saver,
    Balanced,
    Performance,
    /// A plan the user or the PC maker made.
    Other,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Controls {
    pub wifi: Option<bool>,
    pub bluetooth: Option<bool>,
    /// 0 to 100.
    pub brightness: Option<u8>,
    pub plan: Option<Plan>,
}

#[cfg_attr(not(windows), allow(dead_code))]
const BALANCED: &str = "381b4222-f694-41f0-9685-ff5bb260df2e";
#[cfg_attr(not(windows), allow(dead_code))]
const PERFORMANCE: &str = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";
#[cfg_attr(not(windows), allow(dead_code))]
const SAVER: &str = "a1841308-3541-4fab-bc81-f71556f20b4a";

/// `powercfg /getactivescheme` prints "Power Scheme GUID: <guid>  (Name)" in the PC's language,
/// so the plan is read from the GUID.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn parse_plan(out: &str) -> Option<Plan> {
    let lower = out.to_ascii_lowercase();
    if !lower.contains("guid") {
        return None;
    }
    Some(if lower.contains(BALANCED) {
        Plan::Balanced
    } else if lower.contains(PERFORMANCE) {
        Plan::Performance
    } else if lower.contains(SAVER) {
        Plan::Saver
    } else {
        Plan::Other
    })
}

/// The `powercfg /setactive` alias for a plan (no "other": that one is chosen in Windows).
pub fn plan_alias(plan: Plan) -> Option<&'static str> {
    match plan {
        Plan::Saver => Some("SCHEME_MAX"),
        Plan::Balanced => Some("SCHEME_BALANCED"),
        Plan::Performance => Some("SCHEME_MIN"),
        Plan::Other => None,
    }
}

/// macOS `networksetup -listallhardwareports`: the device under "Hardware Port: Wi-Fi".
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn wifi_device(out: &str) -> Option<String> {
    let mut lines = out.lines();
    while let Some(l) = lines.next() {
        if l.trim().eq_ignore_ascii_case("Hardware Port: Wi-Fi")
            || l.trim() == "Hardware Port: AirPort"
        {
            return lines
                .next()
                .and_then(|d| d.trim().strip_prefix("Device:"))
                .map(|d| d.trim().to_owned());
        }
    }
    None
}

fn fail(e: String) -> AppError {
    AppError::io(e)
}

async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> std::result::Result<T, String> + Send + 'static,
) -> Result<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .unwrap_or_else(|_| Err("Pluto couldn't reach that setting.".to_owned()))
        .map_err(fail)
}

#[tauri::command]
pub async fn controls_get() -> Result<Controls> {
    blocking(|| Ok(os::read())).await
}

#[tauri::command]
pub async fn controls_set_wifi(on: bool) -> Result<()> {
    blocking(move || os::set_wifi(on)).await
}

#[tauri::command]
pub async fn controls_set_bluetooth(on: bool) -> Result<()> {
    blocking(move || os::set_bluetooth(on)).await
}

#[tauri::command]
pub async fn controls_set_brightness(level: u8) -> Result<()> {
    let level = level.min(100);
    blocking(move || os::set_brightness(level)).await
}

#[tauri::command]
pub async fn controls_set_plan(plan: Plan) -> Result<()> {
    let alias = plan_alias(plan).ok_or_else(|| {
        AppError::validation("plan", "Choose that plan in Windows' power settings.")
    })?;
    blocking(move || os::set_plan(alias)).await
}

#[cfg(windows)]
mod os {
    use super::{parse_plan, Controls};
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    use windows::Devices::Radios::{Radio, RadioKind, RadioState};

    const NO_WINDOW: u32 = 0x0800_0000;

    fn run(program: &str, args: &[&str]) -> Option<String> {
        let out = Command::new(program)
            .args(args)
            .creation_flags(NO_WINDOW)
            .output()
            .ok()?;
        out.status
            .success()
            .then(|| String::from_utf8_lossy(&out.stdout).into_owned())
    }

    fn powershell(script: &str) -> Option<String> {
        run(
            "powershell",
            &["-NoProfile", "-NonInteractive", "-Command", script],
        )
    }

    fn radio(kind: RadioKind) -> Option<Radio> {
        // SAFETY: COM initialised for this blocking thread before any WinRT call.
        unsafe {
            let _ = windows::Win32::System::Com::CoInitializeEx(
                None,
                windows::Win32::System::Com::COINIT_MULTITHREADED,
            );
        }
        let radios = Radio::GetRadiosAsync().ok()?.join().ok()?;
        radios.into_iter().find(|r| r.Kind().ok() == Some(kind))
    }

    fn radio_on(kind: RadioKind) -> Option<bool> {
        radio(kind)
            .and_then(|r| r.State().ok())
            .map(|s| s == RadioState::On)
    }

    fn set_radio(kind: RadioKind, on: bool, name: &str) -> Result<(), String> {
        let r = radio(kind).ok_or_else(|| format!("No {name} on this computer."))?;
        let _ = Radio::RequestAccessAsync().and_then(|a| a.join());
        let state = if on { RadioState::On } else { RadioState::Off };
        let status = r
            .SetStateAsync(state)
            .and_then(|a| a.join())
            .map_err(|_| format!("Windows didn't let Pluto switch {name}."))?;
        if status == windows::Devices::Radios::RadioAccessStatus::Allowed {
            Ok(())
        } else {
            Err(format!(
                "Windows didn't let Pluto switch {name}. Allow it in Settings › Privacy › Radios."
            ))
        }
    }

    /// Runs `f` on its own thread and gives up after `wait` (a hung radio or PowerShell must not
    /// hold the others back; owner 2026-12-04: values showed wrong while one was slow).
    fn within<T: Send + 'static>(
        wait: std::time::Duration,
        f: impl FnOnce() -> Option<T> + Send + 'static,
    ) -> impl FnOnce() -> Option<T> {
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let _ = tx.send(f());
        });
        move || rx.recv_timeout(wait).ok().flatten()
    }

    pub fn read() -> Controls {
        use std::time::Duration;
        // All four at once, each on its own thread with its own COM set-up.
        let brightness = within(Duration::from_secs(5), || {
            powershell("(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1).CurrentBrightness")
                .and_then(|s| s.trim().parse::<u8>().ok())
                .map(|b| b.min(100))
        });
        let wifi = within(Duration::from_secs(3), || radio_on(RadioKind::WiFi));
        let bluetooth = within(Duration::from_secs(3), || radio_on(RadioKind::Bluetooth));
        let plan = within(Duration::from_secs(3), || {
            run("powercfg", &["/getactivescheme"]).and_then(|s| parse_plan(&s))
        });
        Controls {
            wifi: wifi(),
            bluetooth: bluetooth(),
            brightness: brightness(),
            plan: plan(),
        }
    }

    pub fn set_wifi(on: bool) -> Result<(), String> {
        set_radio(RadioKind::WiFi, on, "Wi-Fi")
    }

    pub fn set_bluetooth(on: bool) -> Result<(), String> {
        set_radio(RadioKind::Bluetooth, on, "Bluetooth")
    }

    pub fn set_brightness(level: u8) -> Result<(), String> {
        powershell(&format!("Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{{Timeout=0;Brightness={level}}} | Out-Null"))
            .map(|_| ())
            .ok_or_else(|| "This screen's brightness can't be set from Pluto (external monitors aren't supported yet).".to_owned())
    }

    pub fn set_plan(alias: &str) -> Result<(), String> {
        run("powercfg", &["/setactive", alias])
            .map(|_| ())
            .ok_or_else(|| "This PC doesn't have that power plan.".to_owned())
    }
}

#[cfg(target_os = "macos")]
mod os {
    use super::{wifi_device, Controls};
    use std::process::Command;

    fn run(args: &[&str]) -> Option<String> {
        let out = Command::new("/usr/sbin/networksetup")
            .args(args)
            .output()
            .ok()?;
        Some(String::from_utf8_lossy(&out.stdout).into_owned())
    }

    fn device() -> Option<String> {
        run(&["-listallhardwareports"]).and_then(|s| wifi_device(&s))
    }

    pub fn read() -> Controls {
        let wifi = device()
            .and_then(|d| run(&["-getairportpower", &d]))
            .map(|s| s.trim_end().ends_with("On"));
        Controls {
            wifi,
            ..Controls::default()
        }
    }

    pub fn set_wifi(on: bool) -> Result<(), String> {
        let d = device().ok_or("No Wi-Fi on this Mac.")?;
        run(&["-setairportpower", &d, if on { "on" } else { "off" }])
            .map(|_| ())
            .ok_or_else(|| "Pluto couldn't switch Wi-Fi.".to_owned())
    }

    pub fn set_bluetooth(_on: bool) -> Result<(), String> {
        Err("Bluetooth can't be switched from Pluto on a Mac yet.".to_owned())
    }

    pub fn set_brightness(_level: u8) -> Result<(), String> {
        Err("Brightness can't be set from Pluto on a Mac yet.".to_owned())
    }

    pub fn set_plan(_alias: &str) -> Result<(), String> {
        Err("Power plans are a Windows setting.".to_owned())
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
mod os {
    use super::Controls;
    use std::process::Command;

    fn nmcli(args: &[&str]) -> Option<String> {
        let out = Command::new("nmcli").args(args).output().ok()?;
        out.status
            .success()
            .then(|| String::from_utf8_lossy(&out.stdout).into_owned())
    }

    pub fn read() -> Controls {
        let wifi = nmcli(&["radio", "wifi"]).map(|s| s.trim() == "enabled");
        Controls {
            wifi,
            ..Controls::default()
        }
    }

    pub fn set_wifi(on: bool) -> Result<(), String> {
        nmcli(&["radio", "wifi", if on { "on" } else { "off" }])
            .map(|_| ())
            .ok_or_else(|| "Switching Wi-Fi needs NetworkManager (nmcli).".to_owned())
    }

    pub fn set_bluetooth(_on: bool) -> Result<(), String> {
        Err("Bluetooth can't be switched from Pluto here yet.".to_owned())
    }

    pub fn set_brightness(_level: u8) -> Result<(), String> {
        Err("Brightness can't be set from Pluto here yet.".to_owned())
    }

    pub fn set_plan(_alias: &str) -> Result<(), String> {
        Err("Power plans are a Windows setting.".to_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_plan_from_the_guid_in_any_language() {
        assert_eq!(
            parse_plan("Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e  (Balanced)"),
            Some(Plan::Balanced)
        );
        assert_eq!(
            parse_plan("GUID du mode de gestion de l'alimentation : 8C5E7FDA-E8BF-4A96-9A85-A6E23A8C635C  (Performances élevées)"),
            Some(Plan::Performance)
        );
        assert_eq!(
            parse_plan("Power Scheme GUID: a1841308-3541-4fab-bc81-f71556f20b4a"),
            Some(Plan::Saver)
        );
        assert_eq!(
            parse_plan("Power Scheme GUID: 11111111-2222-3333-4444-555555555555  (Dell)"),
            Some(Plan::Other)
        );
        assert_eq!(parse_plan(""), None);
    }

    #[test]
    fn plan_aliases_match_powercfg() {
        // powercfg's names are odd: SCHEME_MAX is the most power saving, SCHEME_MIN the least.
        assert_eq!(plan_alias(Plan::Saver), Some("SCHEME_MAX"));
        assert_eq!(plan_alias(Plan::Performance), Some("SCHEME_MIN"));
        assert_eq!(plan_alias(Plan::Balanced), Some("SCHEME_BALANCED"));
        assert_eq!(plan_alias(Plan::Other), None);
    }

    #[test]
    fn finds_the_mac_wifi_device() {
        let out = "Hardware Port: Ethernet\nDevice: en1\n\nHardware Port: Wi-Fi\nDevice: en0\nEthernet Address: aa";
        assert_eq!(wifi_device(out).as_deref(), Some("en0"));
        assert_eq!(wifi_device("Hardware Port: Ethernet\nDevice: en1"), None);
    }
}
