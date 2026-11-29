use tauri::AppHandle;

use crate::services::settings::{self, UserSettings};

#[tauri::command]
pub fn get_settings(app: AppHandle) -> Result<UserSettings, String> {
    settings::get_settings(&app)
}

#[tauri::command]
pub fn update_settings(app: AppHandle, settings: UserSettings) -> Result<UserSettings, String> {
    settings::update_settings(&app, settings)
}

#[tauri::command]
pub fn reset_settings(app: AppHandle) -> Result<UserSettings, String> {
    settings::reset_settings(&app)
}
