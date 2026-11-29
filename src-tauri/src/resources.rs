//! System resources badge (P5 item 4, FR-73), the OS half. The page asks for a reading only while
//! the badge is on screen; nothing runs in the background. Rules in `pluto_core::resources`.

use std::sync::Mutex;

use pluto_core::resources::{percent, Resources};
use sysinfo::{CpuRefreshKind, Disks, MemoryRefreshKind, RefreshKind, System};
use tauri::State;

/// Kept between readings so CPU use is measured over the time since the last one.
pub struct ResourceReader(Mutex<System>);

impl Default for ResourceReader {
    fn default() -> Self {
        Self(Mutex::new(System::new_with_specifics(
            RefreshKind::nothing()
                .with_cpu(CpuRefreshKind::nothing().with_cpu_usage())
                .with_memory(MemoryRefreshKind::nothing().with_ram()),
        )))
    }
}

/// The disk the system runs from (C:\ on Windows, / elsewhere), else the largest.
fn disk_used() -> u8 {
    let disks = Disks::new_with_refreshed_list();
    let root = if cfg!(windows) { "C:\\" } else { "/" };
    let pick = disks
        .list()
        .iter()
        .find(|d| d.mount_point().to_string_lossy().eq_ignore_ascii_case(root))
        .or_else(|| disks.list().iter().max_by_key(|d| d.total_space()));
    pick.map_or(0, |d| {
        let total = d.total_space() as f64;
        percent(total - d.available_space() as f64, total)
    })
}

#[cfg(windows)]
fn battery() -> Option<(u8, bool)> {
    use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    let mut s: SYSTEM_POWER_STATUS = unsafe { std::mem::zeroed() };
    // SAFETY: a plain out-parameter struct.
    if unsafe { GetSystemPowerStatus(&mut s) } == 0 {
        return None;
    }
    // 128: no battery; 255: unknown.
    if s.BatteryFlag & 128 != 0 || s.BatteryLifePercent > 100 {
        return None;
    }
    Some((s.BatteryLifePercent, s.ACLineStatus == 1))
}

#[cfg(target_os = "macos")]
fn battery() -> Option<(u8, bool)> {
    let out = std::process::Command::new("/usr/bin/pmset")
        .args(["-g", "batt"])
        .output()
        .ok()?;
    pluto_core::resources::parse_pmset(&String::from_utf8_lossy(&out.stdout))
}

#[cfg(not(any(windows, target_os = "macos")))]
fn battery() -> Option<(u8, bool)> {
    let dir = std::fs::read_dir("/sys/class/power_supply").ok()?;
    for e in dir.flatten() {
        let p = e.path();
        if std::fs::read_to_string(p.join("type")).ok()?.trim() != "Battery" {
            continue;
        }
        let cap: u8 = std::fs::read_to_string(p.join("capacity"))
            .ok()?
            .trim()
            .parse()
            .ok()?;
        let st = std::fs::read_to_string(p.join("status")).unwrap_or_default();
        return Some((cap.min(100), matches!(st.trim(), "Charging" | "Full")));
    }
    None
}

/// One reading for the badge.
#[tauri::command]
pub async fn system_resources(
    reader: State<'_, ResourceReader>,
) -> pluto_core::error::Result<Resources> {
    let (cpu, ram) = {
        let mut sys = reader
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let cpu = sys.global_cpu_usage();
        (
            percent(f64::from(cpu), 100.0),
            percent(sys.used_memory() as f64, sys.total_memory() as f64),
        )
    };
    let (disk, bat) = tauri::async_runtime::spawn_blocking(|| (disk_used(), battery()))
        .await
        .unwrap_or((0, None));
    Ok(Resources {
        cpu,
        ram,
        disk,
        battery: bat.map(|b| b.0),
        charging: bat.map(|b| b.1),
    })
}
