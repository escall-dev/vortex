use tauri::AppHandle;

use crate::services::audio::{self, AudioSnapshot};

#[tauri::command]
pub async fn get_audio_snapshot() -> Result<AudioSnapshot, String> {
    tauri::async_runtime::spawn_blocking(audio::get_audio_snapshot)
        .await
        .map_err(|e| format!("audio snapshot worker failed: {e}"))?
}

#[tauri::command]
pub async fn set_master_volume(app: AppHandle, volume: f32) -> Result<f32, String> {
    let val = tauri::async_runtime::spawn_blocking(move || audio::set_master_volume(volume))
        .await
        .map_err(|e| format!("set_master_volume worker failed: {e}"))??;
    audio::notify_audio_dirty(&app);
    Ok(val)
}

#[tauri::command]
pub async fn set_master_mute(app: AppHandle, muted: bool) -> Result<bool, String> {
    let val = tauri::async_runtime::spawn_blocking(move || audio::set_master_mute(muted))
        .await
        .map_err(|e| format!("set_master_mute worker failed: {e}"))??;
    audio::notify_audio_dirty(&app);
    Ok(val)
}

#[tauri::command]
pub async fn set_mic_mute(app: AppHandle, muted: bool) -> Result<bool, String> {
    let val = tauri::async_runtime::spawn_blocking(move || audio::set_mic_mute(muted))
        .await
        .map_err(|e| format!("set_mic_mute worker failed: {e}"))??;
    audio::notify_audio_dirty(&app);
    Ok(val)
}

#[tauri::command]
pub async fn set_app_volume(app: AppHandle, pid: u32, volume: f32) -> Result<f32, String> {
    let val = tauri::async_runtime::spawn_blocking(move || audio::set_app_volume(pid, volume))
        .await
        .map_err(|e| format!("set_app_volume worker failed: {e}"))??;
    audio::notify_audio_dirty(&app);
    Ok(val)
}

#[tauri::command]
pub async fn set_app_mute(app: AppHandle, pid: u32, muted: bool) -> Result<bool, String> {
    let val = tauri::async_runtime::spawn_blocking(move || audio::set_app_mute(pid, muted))
        .await
        .map_err(|e| format!("set_app_mute worker failed: {e}"))??;
    audio::notify_audio_dirty(&app);
    Ok(val)
}
