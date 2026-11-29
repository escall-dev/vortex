use tauri::AppHandle;

use crate::services::window_manager;
use crate::state::{DockMode, IslandStatus};

#[tauri::command]
pub fn show_island(app: AppHandle) -> Result<(), String> {
    window_manager::show(&app)
}

#[tauri::command]
pub fn hide_island(app: AppHandle) -> Result<(), String> {
    window_manager::hide(&app)
}

#[tauri::command]
pub fn close_island(app: AppHandle) -> Result<(), String> {
    window_manager::close_to_tray(&app)
}

#[tauri::command]
pub fn toggle_island(app: AppHandle) -> Result<bool, String> {
    window_manager::toggle(&app)
}

#[tauri::command]
pub fn get_island_visibility(app: AppHandle) -> Result<bool, String> {
    window_manager::is_visible(&app)
}

#[tauri::command]
pub fn recenter_island(app: AppHandle) -> Result<(), String> {
    window_manager::recenter(&app)
}

#[tauri::command]
pub fn resize_island(app: AppHandle, width: f64, height: f64) -> Result<IslandStatus, String> {
    window_manager::resize(&app, width, height)
}

#[tauri::command]
pub fn move_island(app: AppHandle, x: f64, y: f64) -> Result<IslandStatus, String> {
    window_manager::move_island(&app, x, y)
}

#[tauri::command]
pub fn set_dock_mode(
    app: AppHandle,
    dock_mode: DockMode,
    x: Option<f64>,
    y: Option<f64>,
) -> Result<IslandStatus, String> {
    window_manager::set_dock_mode(&app, dock_mode, x, y)
}

#[tauri::command]
pub fn get_island_status(app: AppHandle) -> Result<IslandStatus, String> {
    window_manager::get_status(&app)
}
