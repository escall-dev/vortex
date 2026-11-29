use serde::{Deserialize, Serialize};

pub const ALLOWED_SETTINGS_URIS: &[(&str, &str)] = &[
    ("sound", "ms-settings:sound"),
    ("display", "ms-settings:display"),
    ("network", "ms-settings:network"),
    ("bluetooth", "ms-settings:bluetooth"),
    ("system", "ms-settings:about"),
    ("ms-settings:sound", "ms-settings:sound"),
    ("ms-settings:display", "ms-settings:display"),
    ("ms-settings:network", "ms-settings:network"),
    ("ms-settings:bluetooth", "ms-settings:bluetooth"),
    ("ms-settings:system", "ms-settings:about"),
    ("ms-settings:about", "ms-settings:about"),
];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BrightnessSnapshot {
    pub supported: bool,
    /// Current brightness percentage (`0..=100`) when supported.
    pub level: Option<u8>,
    pub reason: Option<String>,
}

/// Validates and normalizes an allowed Windows `ms-settings:` URI or shortcut key.
pub fn validate_settings_uri(input: &str) -> Result<&'static str, String> {
    let normalized = input.trim().to_ascii_lowercase();
    for &(key, uri) in ALLOWED_SETTINGS_URIS {
        if normalized == key {
            return Ok(uri);
        }
    }
    Err(format!("unsupported or disallowed settings URI: '{input}'"))
}

/// Clamps brightness percentage to `0..=100`.
pub fn clamp_brightness_percent(level: u8) -> u8 {
    level.min(100)
}

/// Maps raw monitor brightness bounds `[min, max]` to `0..=100` percentage.
pub fn normalize_brightness(current: u32, min: u32, max: u32) -> u8 {
    if max <= min {
        return 0;
    }
    let clamped = current.clamp(min, max);
    let pct = ((clamped - min) as f64 / (max - min) as f64) * 100.0;
    pct.round().clamp(0.0, 100.0) as u8
}

#[cfg(windows)]
mod win_quick_actions {
    use super::{clamp_brightness_percent, normalize_brightness, BrightnessSnapshot};
    use windows::core::{w, PCWSTR};
    use windows::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
        GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness, PHYSICAL_MONITOR,
    };
    use windows::Win32::Foundation::POINT;
    use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTOPRIMARY};
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    pub fn get_brightness() -> BrightnessSnapshot {
        unsafe {
            let hmon = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
            let mut count: u32 = 0;
            if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_err() || count == 0 {
                return BrightnessSnapshot {
                    supported: false,
                    level: None,
                    reason: Some(
                        "Display does not expose DDC/CI brightness control".to_string(),
                    ),
                };
            }

            let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
            if GetPhysicalMonitorsFromHMONITOR(hmon, &mut monitors).is_err() {
                return BrightnessSnapshot {
                    supported: false,
                    level: None,
                    reason: Some("Unable to query physical monitor handle".to_string()),
                };
            }

            let mut min: u32 = 0;
            let mut current: u32 = 0;
            let mut max: u32 = 0;
            let ok = GetMonitorBrightness(
                monitors[0].hPhysicalMonitor,
                &mut min,
                &mut current,
                &mut max,
            ) != 0;

            let _ = DestroyPhysicalMonitors(&monitors);

            if ok && max > min {
                BrightnessSnapshot {
                    supported: true,
                    level: Some(normalize_brightness(current, min, max)),
                    reason: None,
                }
            } else {
                BrightnessSnapshot {
                    supported: false,
                    level: None,
                    reason: Some(
                        "Display blocked or does not support DDC/CI brightness".to_string(),
                    ),
                }
            }
        }
    }

    pub fn set_brightness(level: u8) -> Result<BrightnessSnapshot, String> {
        let target_pct = clamp_brightness_percent(level);
        unsafe {
            let hmon = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
            let mut count: u32 = 0;
            if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_err() || count == 0 {
                return Ok(BrightnessSnapshot {
                    supported: false,
                    level: None,
                    reason: Some(
                        "Display does not expose DDC/CI brightness control".to_string(),
                    ),
                });
            }

            let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
            if GetPhysicalMonitorsFromHMONITOR(hmon, &mut monitors).is_err() {
                return Ok(BrightnessSnapshot {
                    supported: false,
                    level: None,
                    reason: Some("Unable to query physical monitor handle".to_string()),
                });
            }

            let mut min: u32 = 0;
            let mut current: u32 = 0;
            let mut max: u32 = 0;
            let read_ok = GetMonitorBrightness(
                monitors[0].hPhysicalMonitor,
                &mut min,
                &mut current,
                &mut max,
            ) != 0;

            let set_ok = if read_ok && max > min {
                let raw_target =
                    min + (((max - min) as f64) * (target_pct as f64 / 100.0)).round() as u32;
                SetMonitorBrightness(monitors[0].hPhysicalMonitor, raw_target.clamp(min, max)) != 0
            } else {
                false
            };

            let _ = DestroyPhysicalMonitors(&monitors);

            if set_ok {
                Ok(BrightnessSnapshot {
                    supported: true,
                    level: Some(target_pct),
                    reason: None,
                })
            } else {
                Ok(BrightnessSnapshot {
                    supported: false,
                    level: None,
                    reason: Some(
                        "Display blocked or does not support DDC/CI brightness".to_string(),
                    ),
                })
            }
        }
    }

    pub fn open_settings_uri(uri: &str) -> Result<bool, String> {
        let wide: Vec<u16> = uri.encode_utf16().chain(std::iter::once(0)).collect();
        let result = unsafe {
            ShellExecuteW(
                None,
                w!("open"),
                PCWSTR(wide.as_ptr()),
                PCWSTR::null(),
                PCWSTR::null(),
                SW_SHOWNORMAL,
            )
        };
        if (result.0 as isize) > 32 {
            Ok(true)
        } else {
            Err(format!("failed to launch '{uri}' via ShellExecuteW"))
        }
    }
}

pub fn get_brightness_snapshot() -> BrightnessSnapshot {
    #[cfg(windows)]
    {
        win_quick_actions::get_brightness()
    }
    #[cfg(not(windows))]
    {
        BrightnessSnapshot {
            supported: false,
            level: None,
            reason: Some("Non-Windows display".to_string()),
        }
    }
}

pub fn set_display_brightness(level: u8) -> Result<BrightnessSnapshot, String> {
    #[cfg(windows)]
    {
        win_quick_actions::set_brightness(level)
    }
    #[cfg(not(windows))]
    {
        let _ = level;
        Ok(BrightnessSnapshot {
            supported: false,
            level: None,
            reason: Some("Non-Windows display".to_string()),
        })
    }
}

pub fn open_windows_settings(uri: &str) -> Result<bool, String> {
    let validated = validate_settings_uri(uri)?;
    #[cfg(windows)]
    {
        win_quick_actions::open_settings_uri(validated)
    }
    #[cfg(not(windows))]
    {
        let _ = validated;
        Ok(false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_uri_validation_allows_only_safe_ms_settings_targets() {
        assert_eq!(validate_settings_uri("sound").unwrap(), "ms-settings:sound");
        assert_eq!(
            validate_settings_uri("ms-settings:display").unwrap(),
            "ms-settings:display"
        );
        assert_eq!(
            validate_settings_uri("MS-SETTINGS:NETWORK").unwrap(),
            "ms-settings:network"
        );
        assert_eq!(
            validate_settings_uri("bluetooth").unwrap(),
            "ms-settings:bluetooth"
        );
        assert_eq!(
            validate_settings_uri("system").unwrap(),
            "ms-settings:about"
        );

        // Reject arbitrary URIs, commands, or path traversal
        assert!(validate_settings_uri("cmd.exe").is_err());
        assert!(validate_settings_uri("https://example.com").is_err());
        assert!(validate_settings_uri("ms-settings:sound & calc.exe").is_err());
        assert!(validate_settings_uri("").is_err());
    }

    #[test]
    fn brightness_normalization_handles_bounds_and_invalid_ranges() {
        assert_eq!(normalize_brightness(50, 0, 100), 50);
        assert_eq!(normalize_brightness(150, 0, 100), 100);
        assert_eq!(normalize_brightness(25, 0, 50), 50);
        assert_eq!(normalize_brightness(10, 10, 10), 0);
        assert_eq!(clamp_brightness_percent(140), 100);
    }
}
