use tauri::AppHandle;

use crate::services::system_monitor::{self, PollingConfig, SystemTelemetrySnapshot};

#[tauri::command]
pub fn get_system_snapshot(app: AppHandle) -> Result<SystemTelemetrySnapshot, String> {
    system_monitor::get_snapshot(&app)
}

#[tauri::command]
pub fn set_telemetry_polling_config(
    app: AppHandle,
    active_interval_ms: Option<u64>,
    idle_interval_ms: Option<u64>,
    paused: Option<bool>,
) -> Result<PollingConfig, String> {
    system_monitor::update_polling_config(&app, active_interval_ms, idle_interval_ms, paused)
}
