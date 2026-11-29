use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

use crate::services::shortcut::{self, DEFAULT_TOGGLE_SHORTCUT_LABEL};
use crate::services::system_monitor::{self, DEFAULT_ACTIVE_INTERVAL_MS};

pub const SETTINGS_UPDATED_EVENT: &str = "settings://updated";
const SETTINGS_FILE_NAME: &str = "settings.json";
const STARTUP_REG_VALUE_NAME: &str = "VORTEXDynamicIsland";

pub const DEFAULT_ACCENT_COLOR: &str = "#F58220";
pub const DEFAULT_MODULES: &[&str] = &[
    "media",
    "system",
    "notifications",
    "sound",
    "timer",
    "stopwatch",
    "ai-usage",
    "calendar",
    "clipboard",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum DefaultDockSetting {
    Notch,
    Floating,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReducedMotionSetting {
    System,
    On,
    Off,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserSettings {
    pub accent_color: String,
    pub default_dock_mode: DefaultDockSetting,
    pub reduced_motion_override: ReducedMotionSetting,
    pub auto_dismiss_ms: Option<u64>,
    pub telemetry_interval_ms: u64,
    pub enabled_modules: Vec<String>,
    pub global_shortcut: String,
    pub launch_at_startup: bool,
}

impl Default for UserSettings {
    fn default() -> Self {
        Self {
            accent_color: DEFAULT_ACCENT_COLOR.to_string(),
            default_dock_mode: DefaultDockSetting::Notch,
            reduced_motion_override: ReducedMotionSetting::System,
            auto_dismiss_ms: None,
            telemetry_interval_ms: DEFAULT_ACTIVE_INTERVAL_MS,
            enabled_modules: DEFAULT_MODULES.iter().map(|s| s.to_string()).collect(),
            global_shortcut: DEFAULT_TOGGLE_SHORTCUT_LABEL.to_string(),
            launch_at_startup: false,
        }
    }
}

/// Validates and normalizes user settings so persisted or incoming values stay within safe bounds.
pub fn normalize_settings(mut settings: UserSettings) -> Result<UserSettings, String> {
    // Validate 6-digit hex accent color
    let trimmed_accent = settings.accent_color.trim();
    let valid_hex = trimmed_accent.len() == 7
        && trimmed_accent.starts_with('#')
        && trimmed_accent[1..].bytes().all(|b| b.is_ascii_hexdigit());
    if !valid_hex {
        return Err(format!("invalid accentColor: '{}'", settings.accent_color));
    }
    settings.accent_color = trimmed_accent.to_ascii_uppercase();

    // Clamp telemetry interval to [500, 30000] ms
    settings.telemetry_interval_ms = settings.telemetry_interval_ms.clamp(500, 30_000);

    // Clamp autoDismissMs when enabled to [2000, 60000] ms
    settings.auto_dismiss_ms = settings.auto_dismiss_ms.map(|ms| ms.clamp(2_000, 60_000));

    // Filter enabledModules to known module IDs and ensure at least one module stays enabled
    let mut filtered: Vec<String> = settings
        .enabled_modules
        .into_iter()
        .filter(|id| DEFAULT_MODULES.contains(&id.as_str()))
        .collect();
    filtered.sort_by_key(|id| {
        DEFAULT_MODULES
            .iter()
            .position(|m| *m == id.as_str())
            .unwrap_or(usize::MAX)
    });
    filtered.dedup();
    if filtered.is_empty() {
        filtered.push("media".to_string());
    }
    settings.enabled_modules = filtered;

    // Validate global shortcut preset
    let (_, canonical_shortcut) = shortcut::parse_shortcut_preset(&settings.global_shortcut)?;
    settings.global_shortcut = canonical_shortcut.to_string();

    Ok(settings)
}

/// Atomically writes settings JSON (`tmp` file then rename/replace) to avoid partial writes.
pub fn save_settings_to_path(path: &Path, settings: &UserSettings) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("failed to create settings directory: {e}"))?;
    }
    let json = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("failed to serialize settings: {e}"))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, &json).map_err(|e| format!("failed to write temp settings file: {e}"))?;

    if fs::rename(&tmp_path, path).is_err() {
        // Windows rename can fail if destination exists; remove and retry cleanly
        let _ = fs::remove_file(path);
        fs::rename(&tmp_path, path)
            .or_else(|_| fs::write(path, &json))
            .map_err(|e| format!("failed to atomically persist settings: {e}"))?;
        let _ = fs::remove_file(&tmp_path);
    }

    Ok(())
}

/// Loads settings from disk, falling back cleanly to `UserSettings::default()` if missing or corrupted.
pub fn load_settings_from_path(path: &Path) -> UserSettings {
    let Ok(raw) = fs::read_to_string(path) else {
        return UserSettings::default();
    };
    let Ok(parsed) = serde_json::from_str::<UserSettings>(&raw) else {
        return UserSettings::default();
    };
    normalize_settings(parsed).unwrap_or_default()
}

#[cfg(windows)]
fn apply_launch_at_startup(enabled: bool) -> Result<(), String> {
    use windows::core::{w, PCWSTR};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_SET_VALUE, REG_SZ,
    };

    unsafe {
        let mut hkey = HKEY::default();
        let open_res = RegOpenKeyExW(
            HKEY_CURRENT_USER,
            w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run"),
            Some(0),
            KEY_SET_VALUE,
            &mut hkey,
        );
        if open_res.is_err() {
            return Err(format!("failed to open HKCU Run registry key: {open_res:?}"));
        }

        let value_name: Vec<u16> = STARTUP_REG_VALUE_NAME
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();

        let result = if enabled {
            let exe = std::env::current_exe()
                .map_err(|e| format!("failed to resolve current exe path: {e}"))?;
            let cmd = format!("\"{}\"", exe.to_string_lossy());
            let wide_cmd: Vec<u16> = cmd.encode_utf16().chain(std::iter::once(0)).collect();
            let byte_slice = std::slice::from_raw_parts(
                wide_cmd.as_ptr() as *const u8,
                wide_cmd.len() * std::mem::size_of::<u16>(),
            );
            let set_res = RegSetValueExW(
                hkey,
                PCWSTR(value_name.as_ptr()),
                Some(0),
                REG_SZ,
                Some(byte_slice),
            );
            if set_res.is_ok() {
                Ok(())
            } else {
                Err(format!("failed to set startup registry value: {set_res:?}"))
            }
        } else {
            // Deleting a non-existent value is fine
            let _ = RegDeleteValueW(hkey, PCWSTR(value_name.as_ptr()));
            Ok(())
        };

        let _ = RegCloseKey(hkey);
        result
    }
}

#[cfg(not(windows))]
fn apply_launch_at_startup(_enabled: bool) -> Result<(), String> {
    Ok(())
}

#[derive(Default)]
pub struct SettingsState {
    pub current: Mutex<UserSettings>,
    pub storage_path: Mutex<Option<PathBuf>>,
}

pub fn init_settings(app: &AppHandle) -> UserSettings {
    let state = app.state::<SettingsState>();
    let loaded = if let Ok(dir) = app.path().app_data_dir() {
        let path = dir.join(SETTINGS_FILE_NAME);
        if let Ok(mut path_guard) = state.storage_path.lock() {
            *path_guard = Some(path.clone());
        }
        load_settings_from_path(&path)
    } else {
        UserSettings::default()
    };

    if let Ok(mut guard) = state.current.lock() {
        *guard = loaded.clone();
    }

    // Apply persisted telemetry interval & shortcut at startup
    let _ = system_monitor::update_polling_config(
        app,
        Some(loaded.telemetry_interval_ms),
        None,
        None,
    );
    if let Err(err) = shortcut::register_global_shortcut(app, &loaded.global_shortcut) {
        eprintln!("VORTEX warning: {err}");
    }

    loaded
}

pub fn get_settings(app: &AppHandle) -> Result<UserSettings, String> {
    let state = app.state::<SettingsState>();
    let guard = state
        .current
        .lock()
        .map_err(|_| "failed to lock settings state".to_string())?;
    Ok(guard.clone())
}

pub fn update_settings(app: &AppHandle, incoming: UserSettings) -> Result<UserSettings, String> {
    let normalized = normalize_settings(incoming)?;
    let state = app.state::<SettingsState>();

    let prev = {
        let guard = state
            .current
            .lock()
            .map_err(|_| "failed to lock settings state".to_string())?;
        guard.clone()
    };

    // Re-register global shortcut first (rolls back automatically if conflict occurs)
    if normalized.global_shortcut != prev.global_shortcut {
        shortcut::register_global_shortcut(app, &normalized.global_shortcut)?;
    }

    // Apply telemetry polling interval to Phase 03 monitor
    if normalized.telemetry_interval_ms != prev.telemetry_interval_ms {
        let _ = system_monitor::update_polling_config(
            app,
            Some(normalized.telemetry_interval_ms),
            None,
            None,
        );
    }

    // Apply Windows HKCU Run startup entry
    if normalized.launch_at_startup != prev.launch_at_startup {
        apply_launch_at_startup(normalized.launch_at_startup)?;
    }

    // Persist atomically to JSON
    if let Ok(path_guard) = state.storage_path.lock() {
        if let Some(path) = path_guard.as_ref() {
            save_settings_to_path(path, &normalized)?;
        }
    }

    if let Ok(mut guard) = state.current.lock() {
        *guard = normalized.clone();
    }

    let _ = app.emit(SETTINGS_UPDATED_EVENT, &normalized);
    Ok(normalized)
}

pub fn reset_settings(app: &AppHandle) -> Result<UserSettings, String> {
    update_settings(app, UserSettings::default())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn default_settings_are_valid_and_complete() {
        let defaults = UserSettings::default();
        assert_eq!(defaults.accent_color, "#F58220");
        assert_eq!(defaults.default_dock_mode, DefaultDockSetting::Notch);
        assert_eq!(defaults.reduced_motion_override, ReducedMotionSetting::System);
        assert_eq!(defaults.telemetry_interval_ms, 2_000);
        assert_eq!(defaults.global_shortcut, "Ctrl+Shift+V");
        assert!(!defaults.launch_at_startup);
        assert!(defaults.enabled_modules.contains(&"media".to_string()));
        assert!(normalize_settings(defaults).is_ok());
    }

    #[test]
    fn atomic_json_round_trip_and_corrupted_file_fallback() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("vortex_settings_test_{nonce}"));
        let path = dir.join("settings.json");

        // Missing file -> defaults
        assert_eq!(load_settings_from_path(&path), UserSettings::default());

        // Round-trip save & load
        let custom = UserSettings {
            accent_color: "#00D2FF".to_string(),
            default_dock_mode: DefaultDockSetting::Floating,
            reduced_motion_override: ReducedMotionSetting::On,
            auto_dismiss_ms: Some(10_000),
            telemetry_interval_ms: 5_000,
            enabled_modules: vec!["media".to_string(), "system".to_string()],
            global_shortcut: "Ctrl+Shift+Space".to_string(),
            launch_at_startup: false,
        };
        save_settings_to_path(&path, &custom).expect("save should succeed");
        let loaded = load_settings_from_path(&path);
        assert_eq!(loaded, custom);

        // Corrupted JSON -> safe default fallback
        fs::write(&path, "{corrupted json!!!").unwrap();
        assert_eq!(load_settings_from_path(&path), UserSettings::default());

        let _ = fs::remove_dir_all(&dir);
    }
}
