use crate::services::quick_actions::{self, BrightnessSnapshot};

#[tauri::command]
pub async fn get_brightness_snapshot() -> Result<BrightnessSnapshot, String> {
    tauri::async_runtime::spawn_blocking(quick_actions::get_brightness_snapshot)
        .await
        .map_err(|e| format!("brightness snapshot worker failed: {e}"))
}

#[tauri::command]
pub async fn set_display_brightness(level: u8) -> Result<BrightnessSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || quick_actions::set_display_brightness(level))
        .await
        .map_err(|e| format!("set_display_brightness worker failed: {e}"))?
}

#[tauri::command]
pub fn open_windows_settings(uri: String) -> Result<bool, String> {
    quick_actions::open_windows_settings(&uri)
}
