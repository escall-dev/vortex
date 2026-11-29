use serde::{Deserialize, Serialize};

const BYTES_PER_GB: f64 = 1024.0 * 1024.0 * 1024.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct CpuTimes {
    pub idle: u64,
    pub kernel: u64,
    pub user: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct RamMetrics {
    pub used_gb: f32,
    pub total_gb: f32,
    pub usage_percent: f32,
}

impl Default for RamMetrics {
    fn default() -> Self {
        Self {
            used_gb: 0.0,
            total_gb: 0.0,
            usage_percent: 0.0,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum PowerSource {
    Ac,
    Battery,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct BatteryMetrics {
    pub has_battery: bool,
    pub percent: Option<u8>,
    pub is_charging: bool,
    pub power_source: PowerSource,
}

impl Default for BatteryMetrics {
    fn default() -> Self {
        Self {
            has_battery: false,
            percent: None,
            is_charging: false,
            power_source: PowerSource::Unknown,
        }
    }
}

/// Computes CPU utilization percentage in `[0.0, 100.0]` from two `GetSystemTimes` samples.
/// On Windows, `kernel` includes `idle`, so total CPU time is `(kernel_delta + user_delta)`.
pub fn calculate_cpu_usage_percent(prev: CpuTimes, curr: CpuTimes) -> f32 {
    let idle_delta = curr.idle.saturating_sub(prev.idle);
    let kernel_delta = curr.kernel.saturating_sub(prev.kernel);
    let user_delta = curr.user.saturating_sub(prev.user);

    let total_delta = kernel_delta.saturating_add(user_delta);
    if total_delta == 0 {
        return 0.0;
    }

    let busy_delta = total_delta.saturating_sub(idle_delta);
    let raw_pct = (busy_delta as f64 / total_delta as f64) * 100.0;
    round_one_decimal(raw_pct.clamp(0.0, 100.0) as f32)
}

/// Converts total and available physical memory bytes into rounded GB and percentage metrics.
pub fn parse_ram_metrics(total_bytes: u64, avail_bytes: u64) -> RamMetrics {
    if total_bytes == 0 {
        return RamMetrics::default();
    }
    let clamped_avail = avail_bytes.min(total_bytes);
    let used_bytes = total_bytes.saturating_sub(clamped_avail);

    let total_gb = round_two_decimals((total_bytes as f64 / BYTES_PER_GB) as f32);
    let used_gb = round_two_decimals((used_bytes as f64 / BYTES_PER_GB) as f32);
    let usage_percent = round_one_decimal(
        ((used_bytes as f64 / total_bytes as f64) * 100.0).clamp(0.0, 100.0) as f32,
    );

    RamMetrics {
        used_gb,
        total_gb,
        usage_percent,
    }
}

/// Parses Win32 `SYSTEM_POWER_STATUS` fields into strongly typed battery metrics.
///
/// Win32 constants:
/// - `ac_line_status`: 0 = Offline (Battery), 1 = Online (AC), 255 = Unknown
/// - `battery_flag`: bit 0x08 = Charging, bit 0x80 = No system battery, 255 = Unknown
/// - `battery_life_percent`: 0..=100, or 255 = Unknown
pub fn parse_battery_status(
    ac_line_status: u8,
    battery_flag: u8,
    battery_life_percent: u8,
) -> BatteryMetrics {
    let power_source = match ac_line_status {
        0 => PowerSource::Battery,
        1 => PowerSource::Ac,
        _ => PowerSource::Unknown,
    };

    let no_battery = battery_flag != 255 && (battery_flag & 0x80) != 0;
    if no_battery {
        return BatteryMetrics {
            has_battery: false,
            percent: None,
            is_charging: false,
            power_source,
        };
    }

    let is_charging = battery_flag != 255 && (battery_flag & 0x08) != 0;
    let percent = if battery_life_percent <= 100 {
        Some(battery_life_percent)
    } else {
        None
    };

    BatteryMetrics {
        has_battery: percent.is_some() || is_charging || power_source == PowerSource::Battery,
        percent,
        is_charging,
        power_source,
    }
}

fn round_one_decimal(v: f32) -> f32 {
    if !v.is_finite() {
        return 0.0;
    }
    (v * 10.0).round() / 10.0
}

fn round_two_decimals(v: f32) -> f32 {
    if !v.is_finite() {
        return 0.0;
    }
    (v * 100.0).round() / 100.0
}

#[cfg(windows)]
fn filetime_to_u64(ft: windows::Win32::Foundation::FILETIME) -> u64 {
    ((ft.dwHighDateTime as u64) << 32) | (ft.dwLowDateTime as u64)
}

#[cfg(windows)]
pub fn read_cpu_times() -> Option<CpuTimes> {
    use windows::Win32::Foundation::FILETIME;
    use windows::Win32::System::Threading::GetSystemTimes;

    let mut idle = FILETIME::default();
    let mut kernel = FILETIME::default();
    let mut user = FILETIME::default();

    unsafe { GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)).ok()? };

    Some(CpuTimes {
        idle: filetime_to_u64(idle),
        kernel: filetime_to_u64(kernel),
        user: filetime_to_u64(user),
    })
}

#[cfg(not(windows))]
pub fn read_cpu_times() -> Option<CpuTimes> {
    None
}

#[cfg(windows)]
pub fn read_ram_metrics() -> RamMetrics {
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};

    let mut status = MEMORYSTATUSEX {
        dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };

    let ok = unsafe { GlobalMemoryStatusEx(&mut status).is_ok() };
    if !ok {
        return RamMetrics::default();
    }

    parse_ram_metrics(status.ullTotalPhys, status.ullAvailPhys)
}

#[cfg(not(windows))]
pub fn read_ram_metrics() -> RamMetrics {
    RamMetrics::default()
}

#[cfg(windows)]
pub fn read_battery_metrics() -> BatteryMetrics {
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

    let mut status = SYSTEM_POWER_STATUS::default();
    let ok = unsafe { GetSystemPowerStatus(&mut status).is_ok() };
    if !ok {
        return BatteryMetrics::default();
    }

    parse_battery_status(
        status.ACLineStatus,
        status.BatteryFlag,
        status.BatteryLifePercent,
    )
}

#[cfg(not(windows))]
pub fn read_battery_metrics() -> BatteryMetrics {
    BatteryMetrics::default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cpu_usage_calculates_expected_percentage() {
        let prev = CpuTimes {
            idle: 1_000,
            kernel: 2_000,
            user: 1_000,
        };
        let curr = CpuTimes {
            idle: 1_500,   // +500 idle
            kernel: 3_000, // +1000 kernel (includes 500 idle)
            user: 2_000,   // +1000 user
        };
        // total = 2000, busy = 1500 -> 75.0%
        assert_eq!(calculate_cpu_usage_percent(prev, curr), 75.0);
    }

    #[test]
    fn cpu_usage_handles_zero_and_saturated_deltas() {
        let same = CpuTimes {
            idle: 500,
            kernel: 1_000,
            user: 1_000,
        };
        assert_eq!(calculate_cpu_usage_percent(same, same), 0.0);

        let full = CpuTimes {
            idle: 500,
            kernel: 1_500,
            user: 1_500,
        };
        assert_eq!(calculate_cpu_usage_percent(same, full), 100.0);
    }

    #[test]
    fn ram_metrics_parses_8gb_system_bounds() {
        let total = 8 * 1024 * 1024 * 1024_u64; // 8.00 GB
        let avail = 3 * 1024 * 1024 * 1024_u64; // 3.00 GB free -> 5.00 GB used (62.5%)
        let ram = parse_ram_metrics(total, avail);
        assert_eq!(ram.total_gb, 8.0);
        assert_eq!(ram.used_gb, 5.0);
        assert_eq!(ram.usage_percent, 62.5);
    }

    #[test]
    fn ram_metrics_guards_zero_and_overflow_avail() {
        assert_eq!(parse_ram_metrics(0, 0), RamMetrics::default());
        let ram = parse_ram_metrics(1024, 9999);
        assert_eq!(ram.used_gb, 0.0);
        assert_eq!(ram.usage_percent, 0.0);
    }

    #[test]
    fn battery_status_parses_charging_discharging_and_desktop() {
        let discharging = parse_battery_status(0, 1, 18);
        assert!(discharging.has_battery);
        assert_eq!(discharging.percent, Some(18));
        assert!(!discharging.is_charging);
        assert_eq!(discharging.power_source, PowerSource::Battery);

        let charging = parse_battery_status(1, 0x08 | 0x01, 64);
        assert!(charging.has_battery);
        assert_eq!(charging.percent, Some(64));
        assert!(charging.is_charging);
        assert_eq!(charging.power_source, PowerSource::Ac);

        let desktop = parse_battery_status(1, 0x80, 255);
        assert!(!desktop.has_battery);
        assert_eq!(desktop.percent, None);
        assert!(!desktop.is_charging);
        assert_eq!(desktop.power_source, PowerSource::Ac);
    }
}
