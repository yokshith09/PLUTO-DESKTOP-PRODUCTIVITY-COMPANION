//! System resources badge (P5 item 4, FR-73): CPU, RAM, disk and battery as small numbers.
//! Off by default; the shell reads the OS only while the badge is on screen. Pure rules here.

use serde::{Deserialize, Serialize};

/// One reading. Percentages 0..=100; `None` where the computer has no such thing (no battery).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Resources {
    pub cpu: u8,
    pub ram: u8,
    /// Used space on the system disk.
    pub disk: u8,
    pub battery: Option<u8>,
    pub charging: Option<bool>,
}

/// How a number reads: fine, busy, or worth a look.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "lowercase")]
pub enum Level {
    Ok,
    Busy,
    High,
}

/// A share as a whole percent, clamped, and 0 when the total is unknown.
pub fn percent(used: f64, total: f64) -> u8 {
    if total.is_nan() || total <= 0.0 || !used.is_finite() {
        return 0;
    }
    ((used / total) * 100.0).round().clamp(0.0, 100.0) as u8
}

/// CPU, RAM and disk: busy from 70 %, high from 90 %.
pub fn load_level(p: u8) -> Level {
    match p {
        90.. => Level::High,
        70..=89 => Level::Busy,
        _ => Level::Ok,
    }
}

/// Battery: low under 20 %, very low under 10 %, never while charging.
pub fn battery_level(p: u8, charging: bool) -> Level {
    match (charging, p) {
        (true, _) => Level::Ok,
        (false, 0..=9) => Level::High,
        (false, 10..=19) => Level::Busy,
        _ => Level::Ok,
    }
}

/// macOS `pmset -g batt`: "... 87%; charging; ..." → (87, charging). `None` with no battery.
pub fn parse_pmset(out: &str) -> Option<(u8, bool)> {
    let line = out.lines().find(|l| l.contains('%'))?;
    let pct = line
        .split('%')
        .next()?
        .rsplit(|c: char| !c.is_ascii_digit())
        .next()?;
    let p: u8 = pct.parse().ok().filter(|p| *p <= 100)?;
    let rest = line.split(';').nth(1).unwrap_or("").trim();
    let charging = rest == "charging" || rest == "charged" || rest.starts_with("finishing");
    Some((p, charging))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn percent_rounds_and_guards() {
        assert_eq!(percent(1.0, 3.0), 33);
        assert_eq!(percent(5.0, 0.0), 0);
        assert_eq!(percent(f64::NAN, 4.0), 0);
        assert_eq!(percent(9.0, 4.0), 100);
    }

    #[test]
    fn levels() {
        assert_eq!(load_level(69), Level::Ok);
        assert_eq!(load_level(70), Level::Busy);
        assert_eq!(load_level(95), Level::High);
        assert_eq!(battery_level(5, false), Level::High);
        assert_eq!(battery_level(15, false), Level::Busy);
        assert_eq!(battery_level(5, true), Level::Ok);
        assert_eq!(battery_level(80, false), Level::Ok);
    }

    #[test]
    fn reads_pmset() {
        let out = "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1234)\t87%; discharging; 4:12 remaining present: true\n";
        assert_eq!(parse_pmset(out), Some((87, false)));
        let out = " -InternalBattery-0 (id=1)\t100%; charged; 0:00 remaining present: true";
        assert_eq!(parse_pmset(out), Some((100, true)));
        assert_eq!(parse_pmset("Now drawing from 'AC Power'\n"), None);
    }
}
