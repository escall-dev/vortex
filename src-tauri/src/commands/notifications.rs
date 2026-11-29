use tauri::AppHandle;

use crate::services::notifications::{
    self, NotificationItem, NotificationPriority, NotificationSource, NotificationStatusSnapshot,
};

#[tauri::command]
pub fn get_notification_status(app: AppHandle) -> Result<NotificationStatusSnapshot, String> {
    notifications::get_status(&app)
}

#[tauri::command]
pub fn get_notifications(app: AppHandle) -> Result<Vec<NotificationItem>, String> {
    notifications::get_notifications(&app)
}

#[tauri::command]
pub fn dismiss_notification(app: AppHandle, id: String) -> Result<bool, String> {
    notifications::dismiss_notification(&app, &id)
}

#[tauri::command]
pub fn clear_notifications(app: AppHandle) -> Result<usize, String> {
    notifications::clear_notifications(&app)
}

#[tauri::command]
pub fn push_notification(
    app: AppHandle,
    id: String,
    app_name: String,
    title: String,
    body: String,
    priority: NotificationPriority,
    source: NotificationSource,
    expires_at_ms: Option<u64>,
) -> Result<NotificationItem, String> {
    let item = NotificationItem {
        id,
        app_name,
        title,
        body,
        priority,
        source,
        created_at_ms: notifications::current_timestamp_ms(),
        expires_at_ms,
        read: false,
    };
    notifications::push_notification(&app, item)
}
