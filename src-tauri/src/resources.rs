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

/// One app's share: all its processes together (Chrome runs dozens).
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLoad {
    pub name: String,
    /// Of the whole computer, 0 to 100.
    pub cpu: f32,
    pub memory_mb: u64,
}

/// The apps using the most CPU and the most memory (owner 2026-12-04: "which app is drawing the
/// most"). Battery per app isn't readable here: Windows keeps it only for its own Settings page.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct TopApps {
    pub cpu: Vec<AppLoad>,
    pub memory: Vec<AppLoad>,
}

/// Groups processes by app name (".exe" dropped, idle skipped) and keeps the top `n` of each.
/// `cpu` per process is as the OS gives it (100 = one core), spread over `cores`.
pub fn top_apps(processes: &[(String, f32, u64)], cores: usize, n: usize) -> TopApps {
    let mut by: std::collections::BTreeMap<String, (f32, u64)> = std::collections::BTreeMap::new();
    for (name, cpu, mem) in processes {
        let name = name.strip_suffix(".exe").unwrap_or(name).trim();
        if name.is_empty()
            || name.eq_ignore_ascii_case("System Idle Process")
            || name.eq_ignore_ascii_case("Idle")
        {
            continue;
        }
        let e = by.entry(name.to_owned()).or_default();
        e.0 += cpu;
        e.1 += mem;
    }
    let cores = cores.max(1) as f32;
    let all: Vec<AppLoad> = by
        .into_iter()
        .map(|(name, (cpu, mem))| AppLoad {
            name,
            cpu: (cpu / cores).min(100.0),
            memory_mb: mem / (1024 * 1024),
        })
        .collect();
    let mut cpu = all.clone();
    cpu.sort_by(|a, b| b.cpu.total_cmp(&a.cpu));
    cpu.retain(|a| a.cpu >= 0.5);
    cpu.truncate(n);
    let mut memory = all;
    memory.sort_by_key(|a| std::cmp::Reverse(a.memory_mb));
    memory.truncate(n);
    TopApps { cpu, memory }
}

/// Kept between readings: CPU use per process is measured over the time since the last one.
#[derive(Default)]
pub struct ProcessReader(Mutex<Option<System>>);

#[tauri::command]
pub async fn system_top_apps(
    reader: State<'_, ProcessReader>,
) -> pluto_core::error::Result<TopApps> {
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate};
    let mut guard = reader
        .0
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let sys = guard.get_or_insert_with(System::new);
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_cpu().with_memory(),
    );
    let cores = std::thread::available_parallelism().map_or(1, std::num::NonZero::get);
    let rows: Vec<(String, f32, u64)> = sys
        .processes()
        .values()
        .map(|p| {
            (
                p.name().to_string_lossy().into_owned(),
                p.cpu_usage(),
                p.memory(),
            )
        })
        .collect();
    Ok(top_apps(&rows, cores, 3))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn groups_an_apps_processes_and_keeps_the_top_three() {
        let mb = 1024 * 1024;
        let rows = vec![
            ("chrome.exe".to_owned(), 40.0, 300 * mb),
            ("chrome.exe".to_owned(), 40.0, 500 * mb),
            ("Code.exe".to_owned(), 20.0, 400 * mb),
            ("System Idle Process".to_owned(), 700.0, 0),
            ("Teams.exe".to_owned(), 8.0, 900 * mb),
            ("notepad.exe".to_owned(), 0.1, 10 * mb),
        ];
        let t = top_apps(&rows, 8, 3);
        assert_eq!(
            t.cpu.iter().map(|a| a.name.as_str()).collect::<Vec<_>>(),
            ["chrome", "Code", "Teams"]
        );
        assert!(
            (t.cpu[0].cpu - 10.0).abs() < 0.01,
            "80% of one core on 8 cores is 10% of the computer"
        );
        assert_eq!(
            t.memory
                .iter()
                .map(|a| (a.name.as_str(), a.memory_mb))
                .collect::<Vec<_>>(),
            [("Teams", 900), ("chrome", 800), ("Code", 400)]
        );
    }

    #[test]
    fn quiet_apps_are_not_listed_for_cpu() {
        let t = top_apps(&[("a".to_owned(), 0.2, 1)], 1, 3);
        assert!(t.cpu.is_empty());
        assert_eq!(t.memory.len(), 1);
    }
}
