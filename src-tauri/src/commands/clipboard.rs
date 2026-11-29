use tauri::AppHandle;

use crate::services::clipboard::{self, ClipboardEntry};

#[tauri::command]
pub fn get_clipboard_history(app: AppHandle) -> Result<Vec<ClipboardEntry>, String> {
    clipboard::get_clipboard_history(&app)
}

#[tauri::command]
pub fn copy_clipboard_item(app: AppHandle, id: String) -> Result<bool, String> {
    clipboard::copy_clipboard_item(&app, &id)
}

#[tauri::command]
pub fn toggle_pin_clipboard_item(
    app: AppHandle,
    id: String,
) -> Result<Vec<ClipboardEntry>, String> {
    clipboard::toggle_pin_clipboard_item(&app, &id)
}

#[tauri::command]
pub fn delete_clipboard_item(app: AppHandle, id: String) -> Result<Vec<ClipboardEntry>, String> {
    clipboard::delete_clipboard_item(&app, &id)
}

#[tauri::command]
pub fn clear_clipboard_history(app: AppHandle) -> Result<Vec<ClipboardEntry>, String> {
    clipboard::clear_clipboard_history(&app)
}
