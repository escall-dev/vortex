use tauri::AppHandle;

use crate::services::ai_usage::{self, AntigravityUsageSnapshot};

#[tauri::command]
pub async fn get_ai_usage_snapshot(app: AppHandle) -> Result<AntigravityUsageSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || ai_usage::get_snapshot(&app))
        .await
        .map_err(|e| format!("ai usage snapshot worker failed: {e}"))?
}
