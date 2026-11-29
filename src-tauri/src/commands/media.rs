use tauri::AppHandle;

use crate::services::media::{self, MediaSessionSnapshot};

#[tauri::command]
pub async fn get_media_snapshot() -> Result<Option<MediaSessionSnapshot>, String> {
    tauri::async_runtime::spawn_blocking(media::get_current_media_session)
        .await
        .map_err(|e| format!("media snapshot worker failed: {e}"))?
}

/// Backwards-compatible alias for Phase 02C callers.
#[tauri::command]
pub async fn get_media_session() -> Result<Option<MediaSessionSnapshot>, String> {
    get_media_snapshot().await
}

#[tauri::command]
pub async fn media_play_pause(app: AppHandle) -> Result<bool, String> {
    let ok = tauri::async_runtime::spawn_blocking(|| media::send_media_command("play_pause"))
        .await
        .map_err(|e| format!("media play_pause worker failed: {e}"))??;
    media::notify_media_dirty(&app);
    Ok(ok)
}

#[tauri::command]
pub async fn media_next_track(app: AppHandle) -> Result<bool, String> {
    let ok = tauri::async_runtime::spawn_blocking(|| media::send_media_command("next"))
        .await
        .map_err(|e| format!("media next worker failed: {e}"))??;
    media::notify_media_dirty(&app);
    Ok(ok)
}

#[tauri::command]
pub async fn media_next(app: AppHandle) -> Result<bool, String> {
    media_next_track(app).await
}

#[tauri::command]
pub async fn media_previous_track(app: AppHandle) -> Result<bool, String> {
    let ok = tauri::async_runtime::spawn_blocking(|| media::send_media_command("previous"))
        .await
        .map_err(|e| format!("media previous worker failed: {e}"))??;
    media::notify_media_dirty(&app);
    Ok(ok)
}

#[tauri::command]
pub async fn media_previous(app: AppHandle) -> Result<bool, String> {
    media_previous_track(app).await
}

#[tauri::command]
pub async fn media_seek(app: AppHandle, position_sec: u64) -> Result<bool, String> {
    let ok = tauri::async_runtime::spawn_blocking(move || media::seek_media(position_sec))
        .await
        .map_err(|e| format!("media seek worker failed: {e}"))??;
    media::notify_media_dirty(&app);
    Ok(ok)
}
