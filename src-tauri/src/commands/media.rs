use crate::services::media::{self, MediaSessionSnapshot};

#[tauri::command]
pub async fn get_media_session() -> Result<Option<MediaSessionSnapshot>, String> {
    tauri::async_runtime::spawn_blocking(media::get_current_media_session)
        .await
        .map_err(|e| format!("media session worker failed: {e}"))?
}

#[tauri::command]
pub async fn media_play_pause() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(|| media::send_media_command("play_pause"))
        .await
        .map_err(|e| format!("media play_pause worker failed: {e}"))?
}

#[tauri::command]
pub async fn media_next() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(|| media::send_media_command("next"))
        .await
        .map_err(|e| format!("media next worker failed: {e}"))?
}

#[tauri::command]
pub async fn media_previous() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(|| media::send_media_command("previous"))
        .await
        .map_err(|e| format!("media previous worker failed: {e}"))?
}
