use std::path::Path;

pub const STARTUP_REG_VALUE_NAME: &str = "VORTEXDynamicIsland";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WindowsApprovalState {
    Absent,
    Enabled,
    Disabled,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StartupRegistrySnapshot {
    pub run_command: Option<String>,
    pub approval: WindowsApprovalState,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum StartupSyncAction {
    Register(String),
    Unregister,
    SyncDisabledInSettings,
    SyncEnabledAndHeal(String),
    NoOp,
}

/// Parses the raw `REG_BINARY` value from
/// `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run`.
///
/// Windows encodes enabled states with an even leading byte (e.g. `0x02`, `0x06`)
/// and disabled states with an odd leading byte (e.g. `0x03`, `0x07`).
pub fn parse_startup_approved_bytes(bytes: &[u8]) -> WindowsApprovalState {
    match bytes.first() {
        None => WindowsApprovalState::Absent,
        Some(&first) if (first & 0x01) == 0 => WindowsApprovalState::Enabled,
        Some(_) => WindowsApprovalState::Disabled,
    }
}

/// Formats the quoted executable command stored under `HKCU\...\Run`.
pub fn format_startup_command(exe_path: &Path) -> String {
    format!("\"{}\"", exe_path.to_string_lossy())
}

/// Pure reconciliation decision between persisted app settings and Windows Startup Apps state.
pub fn decide_startup_reconciliation(
    setting_enabled: bool,
    snapshot: &StartupRegistrySnapshot,
    current_exe_cmd: &str,
) -> StartupSyncAction {
    if setting_enabled {
        if snapshot.run_command.is_some() && snapshot.approval == WindowsApprovalState::Disabled {
            // User explicitly disabled VORTEX in Windows Settings -> Startup Apps / Task Manager.
            StartupSyncAction::SyncDisabledInSettings
        } else if snapshot.run_command.as_deref() == Some(current_exe_cmd) {
            StartupSyncAction::NoOp
        } else {
            // First launch without installer, missing key, or exe moved after update -> heal.
            StartupSyncAction::Register(current_exe_cmd.to_string())
        }
    } else if snapshot.run_command.is_some() && snapshot.approval == WindowsApprovalState::Enabled {
        // User explicitly re-enabled VORTEX in Windows Settings / Task Manager.
        StartupSyncAction::SyncEnabledAndHeal(current_exe_cmd.to_string())
    } else if snapshot.run_command.is_some() && snapshot.approval == WindowsApprovalState::Absent {
        // Stray Run entry exists while settings say disabled -> remove it cleanly.
        StartupSyncAction::Unregister
    } else {
        StartupSyncAction::NoOp
    }
}

#[cfg(windows)]
mod win_impl {
    use super::{
        decide_startup_reconciliation, format_startup_command, parse_startup_approved_bytes,
        StartupRegistrySnapshot, StartupSyncAction, WindowsApprovalState, STARTUP_REG_VALUE_NAME,
    };
    use std::path::Path;
    use windows::core::{w, PCWSTR};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY,
        HKEY_CURRENT_USER, KEY_QUERY_VALUE, KEY_SET_VALUE, REG_BINARY, REG_EXPAND_SZ, REG_SZ,
        REG_VALUE_TYPE,
    };

    const RUN_SUBKEY: PCWSTR = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
    const STARTUP_APPROVED_SUBKEY: PCWSTR =
        w!("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run");

    fn to_wide_null(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn read_run_value() -> Option<String> {
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                RUN_SUBKEY,
                Some(0),
                KEY_QUERY_VALUE,
                &mut hkey,
            )
            .is_err()
            {
                return None;
            }

            let value_name = to_wide_null(STARTUP_REG_VALUE_NAME);
            let mut value_type = REG_VALUE_TYPE::default();
            let mut byte_len: u32 = 0;

            let size_ok = RegQueryValueExW(
                hkey,
                PCWSTR(value_name.as_ptr()),
                None,
                Some(&mut value_type),
                None,
                Some(&mut byte_len),
            )
            .is_ok();

            let result = if size_ok
                && byte_len > 0
                && (value_type == REG_SZ || value_type == REG_EXPAND_SZ)
            {
                let mut buf = vec![0u8; byte_len as usize];
                if RegQueryValueExW(
                    hkey,
                    PCWSTR(value_name.as_ptr()),
                    None,
                    Some(&mut value_type),
                    Some(buf.as_mut_ptr()),
                    Some(&mut byte_len),
                )
                .is_ok()
                {
                    let u16_len = (byte_len as usize) / 2;
                    let mut wide = Vec::with_capacity(u16_len);
                    for chunk in buf[..u16_len * 2].chunks_exact(2) {
                        wide.push(u16::from_le_bytes([chunk[0], chunk[1]]));
                    }
                    while wide.last() == Some(&0) {
                        wide.pop();
                    }
                    Some(String::from_utf16_lossy(&wide))
                } else {
                    None
                }
            } else {
                None
            };

            let _ = RegCloseKey(hkey);
            result
        }
    }

    fn read_startup_approved_state() -> WindowsApprovalState {
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                STARTUP_APPROVED_SUBKEY,
                Some(0),
                KEY_QUERY_VALUE,
                &mut hkey,
            )
            .is_err()
            {
                return WindowsApprovalState::Absent;
            }

            let value_name = to_wide_null(STARTUP_REG_VALUE_NAME);
            let mut value_type = REG_VALUE_TYPE::default();
            let mut byte_len: u32 = 0;

            let size_ok = RegQueryValueExW(
                hkey,
                PCWSTR(value_name.as_ptr()),
                None,
                Some(&mut value_type),
                None,
                Some(&mut byte_len),
            )
            .is_ok();

            let state = if size_ok && byte_len > 0 && value_type == REG_BINARY {
                let mut buf = vec![0u8; byte_len as usize];
                if RegQueryValueExW(
                    hkey,
                    PCWSTR(value_name.as_ptr()),
                    None,
                    Some(&mut value_type),
                    Some(buf.as_mut_ptr()),
                    Some(&mut byte_len),
                )
                .is_ok()
                {
                    parse_startup_approved_bytes(&buf[..byte_len as usize])
                } else {
                    WindowsApprovalState::Absent
                }
            } else {
                WindowsApprovalState::Absent
            };

            let _ = RegCloseKey(hkey);
            state
        }
    }

    fn write_run_value(cmd: &str) -> Result<(), String> {
        unsafe {
            let mut hkey = HKEY::default();
            let open_res = RegOpenKeyExW(
                HKEY_CURRENT_USER,
                RUN_SUBKEY,
                Some(0),
                KEY_SET_VALUE,
                &mut hkey,
            );
            if open_res.is_err() {
                return Err(format!("failed to open HKCU Run registry key: {open_res:?}"));
            }

            let value_name = to_wide_null(STARTUP_REG_VALUE_NAME);
            let wide_cmd = to_wide_null(cmd);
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
            let _ = RegCloseKey(hkey);

            if set_res.is_ok() {
                Ok(())
            } else {
                Err(format!("failed to set startup registry value: {set_res:?}"))
            }
        }
    }

    fn delete_value_if_present(subkey: PCWSTR) {
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(HKEY_CURRENT_USER, subkey, Some(0), KEY_SET_VALUE, &mut hkey).is_ok() {
                let value_name = to_wide_null(STARTUP_REG_VALUE_NAME);
                let _ = RegDeleteValueW(hkey, PCWSTR(value_name.as_ptr()));
                let _ = RegCloseKey(hkey);
            }
        }
    }

    pub fn read_startup_snapshot() -> StartupRegistrySnapshot {
        StartupRegistrySnapshot {
            run_command: read_run_value(),
            approval: read_startup_approved_state(),
        }
    }

    pub fn apply_launch_at_startup_for_exe(enabled: bool, exe_path: &Path) -> Result<(), String> {
        if enabled {
            let cmd = format_startup_command(exe_path);
            write_run_value(&cmd)?;
            // Clear any previous Windows Task Manager / Settings disabled override so
            // re-enabling from VORTEX Settings immediately takes effect.
            delete_value_if_present(STARTUP_APPROVED_SUBKEY);
            Ok(())
        } else {
            delete_value_if_present(RUN_SUBKEY);
            delete_value_if_present(STARTUP_APPROVED_SUBKEY);
            Ok(())
        }
    }

    pub fn apply_launch_at_startup(enabled: bool) -> Result<(), String> {
        if cfg!(debug_assertions) {
            return Ok(());
        }
        let exe = std::env::current_exe()
            .map_err(|e| format!("failed to resolve current exe path: {e}"))?;
        apply_launch_at_startup_for_exe(enabled, &exe)
    }

    pub fn reconcile_on_startup(setting_enabled: bool) -> Result<bool, String> {
        if cfg!(debug_assertions) {
            return Ok(setting_enabled);
        }

        let exe = std::env::current_exe()
            .map_err(|e| format!("failed to resolve current exe path: {e}"))?;
        let current_exe_cmd = format_startup_command(&exe);
        let snapshot = read_startup_snapshot();

        match decide_startup_reconciliation(setting_enabled, &snapshot, &current_exe_cmd) {
            StartupSyncAction::Register(cmd) => {
                write_run_value(&cmd)?;
                delete_value_if_present(STARTUP_APPROVED_SUBKEY);
                Ok(true)
            }
            StartupSyncAction::Unregister => {
                delete_value_if_present(RUN_SUBKEY);
                delete_value_if_present(STARTUP_APPROVED_SUBKEY);
                Ok(false)
            }
            StartupSyncAction::SyncDisabledInSettings => Ok(false),
            StartupSyncAction::SyncEnabledAndHeal(cmd) => {
                if snapshot.run_command.as_deref() != Some(cmd.as_str()) {
                    write_run_value(&cmd)?;
                }
                Ok(true)
            }
            StartupSyncAction::NoOp => Ok(setting_enabled),
        }
    }
}

#[cfg(not(windows))]
mod win_impl {
    pub fn apply_launch_at_startup(_enabled: bool) -> Result<(), String> {
        Ok(())
    }

    pub fn reconcile_on_startup(setting_enabled: bool) -> Result<bool, String> {
        Ok(setting_enabled)
    }
}

pub use win_impl::{apply_launch_at_startup, reconcile_on_startup};

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn parses_windows_startup_approved_bytes() {
        assert_eq!(parse_startup_approved_bytes(&[]), WindowsApprovalState::Absent);
        assert_eq!(
            parse_startup_approved_bytes(&[0x02, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
            WindowsApprovalState::Enabled
        );
        assert_eq!(
            parse_startup_approved_bytes(&[0x06, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
            WindowsApprovalState::Enabled
        );
        assert_eq!(
            parse_startup_approved_bytes(&[0x03, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8]),
            WindowsApprovalState::Disabled
        );
        assert_eq!(
            parse_startup_approved_bytes(&[0x07, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8]),
            WindowsApprovalState::Disabled
        );
    }

    #[test]
    fn formats_quoted_startup_command() {
        let path = PathBuf::from(r"C:\Users\Test\AppData\Local\VORTEX Dynamic Island\vortex.exe");
        assert_eq!(
            format_startup_command(&path),
            r#""C:\Users\Test\AppData\Local\VORTEX Dynamic Island\vortex.exe""#
        );
    }

    #[test]
    fn reconciliation_registers_on_first_run_and_heals_stale_path() {
        let current = r#""C:\App\vortex.exe""#;

        // Fresh run without installer entry -> registers
        let missing = StartupRegistrySnapshot {
            run_command: None,
            approval: WindowsApprovalState::Absent,
        };
        assert_eq!(
            decide_startup_reconciliation(true, &missing, current),
            StartupSyncAction::Register(current.to_string())
        );

        // Stale exe path after update/move -> heals
        let stale = StartupRegistrySnapshot {
            run_command: Some(r#""C:\Old\vortex.exe""#.to_string()),
            approval: WindowsApprovalState::Absent,
        };
        assert_eq!(
            decide_startup_reconciliation(true, &stale, current),
            StartupSyncAction::Register(current.to_string())
        );

        // Exact match -> NoOp
        let synced = StartupRegistrySnapshot {
            run_command: Some(current.to_string()),
            approval: WindowsApprovalState::Absent,
        };
        assert_eq!(
            decide_startup_reconciliation(true, &synced, current),
            StartupSyncAction::NoOp
        );
    }

    #[test]
    fn reconciliation_respects_windows_startup_apps_disable_and_reenable() {
        let current = r#""C:\App\vortex.exe""#;

        // User disabled in Task Manager / Windows Settings -> sync settings to false
        let disabled_in_win = StartupRegistrySnapshot {
            run_command: Some(current.to_string()),
            approval: WindowsApprovalState::Disabled,
        };
        assert_eq!(
            decide_startup_reconciliation(true, &disabled_in_win, current),
            StartupSyncAction::SyncDisabledInSettings
        );
        // Once synced to false, subsequent runs are NoOp
        assert_eq!(
            decide_startup_reconciliation(false, &disabled_in_win, current),
            StartupSyncAction::NoOp
        );

        // User re-enabled in Task Manager / Windows Settings -> sync settings to true & heal
        let reenabled_in_win = StartupRegistrySnapshot {
            run_command: Some(r#""C:\Old\vortex.exe""#.to_string()),
            approval: WindowsApprovalState::Enabled,
        };
        assert_eq!(
            decide_startup_reconciliation(false, &reenabled_in_win, current),
            StartupSyncAction::SyncEnabledAndHeal(current.to_string())
        );

        // Stray Run key while settings say false (no Windows approval) -> unregister
        let stray = StartupRegistrySnapshot {
            run_command: Some(current.to_string()),
            approval: WindowsApprovalState::Absent,
        };
        assert_eq!(
            decide_startup_reconciliation(false, &stray, current),
            StartupSyncAction::Unregister
        );
    }
}
