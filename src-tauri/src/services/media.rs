use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct MediaSessionSnapshot {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub is_playing: bool,
    pub position_sec: u64,
    pub duration_sec: u64,
    pub source_app: String,
    pub thumbnail_data_url: Option<String>,
}

#[cfg(windows)]
mod win_media {
    use super::MediaSessionSnapshot;
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    use std::sync::Mutex;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession,
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };
    use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference};

    struct ThumbnailCache {
        key: String,
        data_url: Option<String>,
    }

    static THUMB_CACHE: Mutex<Option<ThumbnailCache>> = Mutex::new(None);

    fn select_session(
        manager: &GlobalSystemMediaTransportControlsSessionManager,
    ) -> Option<GlobalSystemMediaTransportControlsSession> {
        if let Ok(sessions) = manager.GetSessions() {
            let count = sessions.Size().unwrap_or(0);
            for i in 0..count {
                if let Ok(session) = sessions.GetAt(i) {
                    let app_id = session
                        .SourceAppUserModelId()
                        .map(|s| s.to_string_lossy().to_lowercase())
                        .unwrap_or_default();
                    if app_id.contains("spotify") {
                        return Some(session);
                    }
                }
            }
        }
        manager.GetCurrentSession().ok()
    }

    fn read_thumbnail_data_url(thumb_ref: &IRandomAccessStreamReference) -> Option<String> {
        let stream = thumb_ref.OpenReadAsync().ok()?.join().ok()?;
        let size = stream.Size().ok()? as usize;
        if size == 0 || size > 4 * 1024 * 1024 {
            return None;
        }

        let input_stream = stream.GetInputStreamAt(0).ok()?;
        let reader = DataReader::CreateDataReader(&input_stream).ok()?;
        let loaded = reader.LoadAsync(size as u32).ok()?.join().ok()? as usize;
        if loaded == 0 {
            return None;
        }

        let mut bytes = vec![0u8; loaded];
        reader.ReadBytes(&mut bytes).ok()?;

        let mime = if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
            "image/png"
        } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
            "image/jpeg"
        } else if bytes.starts_with(b"RIFF") {
            "image/webp"
        } else {
            "image/png"
        };

        Some(format!("data:{mime};base64,{}", STANDARD.encode(&bytes)))
    }

    pub fn get_current_media_session() -> Result<Option<MediaSessionSnapshot>, String> {
        let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .map_err(|e| format!("failed to request GSMTC session manager: {e}"))?
            .join()
            .map_err(|e| format!("failed to await GSMTC session manager: {e}"))?;

        let Some(session) = select_session(&manager) else {
            return Ok(None);
        };

        let source_app = session
            .SourceAppUserModelId()
            .map(|s| s.to_string_lossy())
            .unwrap_or_default();

        let props = session
            .TryGetMediaPropertiesAsync()
            .map_err(|e| format!("failed to request media properties: {e}"))?
            .join()
            .map_err(|e| format!("failed to await media properties: {e}"))?;

        let title = props.Title().map(|s| s.to_string_lossy()).unwrap_or_default();
        if title.trim().is_empty() {
            return Ok(None);
        }
        let artist = props.Artist().map(|s| s.to_string_lossy()).unwrap_or_default();
        let album = props
            .AlbumTitle()
            .map(|s| s.to_string_lossy())
            .unwrap_or_default();

        let is_playing = session
            .GetPlaybackInfo()
            .and_then(|info| info.PlaybackStatus())
            .map(|status| status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
            .unwrap_or(false);

        let (position_sec, duration_sec) = session
            .GetTimelineProperties()
            .map(|tl| {
                let pos_100ns = tl.Position().map(|d| d.Duration).unwrap_or(0).max(0);
                let end_100ns = tl.EndTime().map(|d| d.Duration).unwrap_or(0).max(0);
                (
                    (pos_100ns / 10_000_000) as u64,
                    (end_100ns / 10_000_000) as u64,
                )
            })
            .unwrap_or((0, 0));

        let cache_key = format!("{source_app}|{title}|{artist}");
        let thumbnail_data_url = {
            let cached = THUMB_CACHE
                .lock()
                .ok()
                .and_then(|guard| {
                    guard
                        .as_ref()
                        .filter(|c| c.key == cache_key)
                        .map(|c| c.data_url.clone())
                });

            if let Some(hit) = cached {
                hit
            } else {
                let loaded = props
                    .Thumbnail()
                    .ok()
                    .and_then(|thumb_ref| read_thumbnail_data_url(&thumb_ref));
                if let Ok(mut guard) = THUMB_CACHE.lock() {
                    *guard = Some(ThumbnailCache {
                        key: cache_key,
                        data_url: loaded.clone(),
                    });
                }
                loaded
            }
        };

        Ok(Some(MediaSessionSnapshot {
            title,
            artist,
            album,
            is_playing,
            position_sec,
            duration_sec,
            source_app,
            thumbnail_data_url,
        }))
    }

    pub fn send_media_command(action: &str) -> Result<bool, String> {
        let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .map_err(|e| format!("failed to request GSMTC session manager: {e}"))?
            .join()
            .map_err(|e| format!("failed to await GSMTC session manager: {e}"))?;

        let Some(session) = select_session(&manager) else {
            return Ok(false);
        };

        let result = match action {
            "play_pause" => session
                .TryTogglePlayPauseAsync()
                .map_err(|e| format!("failed to toggle playback: {e}"))?
                .join()
                .map_err(|e| format!("failed to await toggle playback: {e}"))?,
            "next" => session
                .TrySkipNextAsync()
                .map_err(|e| format!("failed to skip next: {e}"))?
                .join()
                .map_err(|e| format!("failed to await skip next: {e}"))?,
            "previous" => session
                .TrySkipPreviousAsync()
                .map_err(|e| format!("failed to skip previous: {e}"))?
                .join()
                .map_err(|e| format!("failed to await skip previous: {e}"))?,
            _ => return Err(format!("unsupported media action: {action}")),
        };

        Ok(result)
    }
}

pub fn get_current_media_session() -> Result<Option<MediaSessionSnapshot>, String> {
    #[cfg(windows)]
    {
        win_media::get_current_media_session()
    }
    #[cfg(not(windows))]
    {
        Ok(None)
    }
}

pub fn send_media_command(action: &str) -> Result<bool, String> {
    #[cfg(windows)]
    {
        win_media::send_media_command(action)
    }
    #[cfg(not(windows))]
    {
        let _ = action;
        Ok(false)
    }
}
