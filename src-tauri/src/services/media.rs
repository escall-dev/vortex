use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

pub const MEDIA_STATE_CHANGED_EVENT: &str = "media://state-changed";
pub const MAX_ARTWORK_CACHE_ENTRIES: usize = 16;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PlaybackStatus {
    Playing,
    Paused,
    Stopped,
    Unknown,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MediaSessionSnapshot {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub playback_status: PlaybackStatus,
    pub is_playing: bool,
    pub position_sec: u64,
    pub duration_sec: u64,
    pub source_app: String,
    pub thumbnail_data_url: Option<String>,
    pub track_key: String,
    pub timestamp_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MediaStateChangedPayload {
    pub session: Option<MediaSessionSnapshot>,
    pub timestamp_ms: u64,
}

/// Bounded in-memory cache for base64 album artwork data URIs keyed by track identity.
#[derive(Debug)]
pub struct ArtworkCache {
    max_entries: usize,
    entries: VecDeque<(String, Option<String>)>,
}

impl ArtworkCache {
    pub fn new(max_entries: usize) -> Self {
        Self {
            max_entries: max_entries.max(1),
            entries: VecDeque::new(),
        }
    }

    pub fn get(&self, key: &str) -> Option<Option<String>> {
        self.entries
            .iter()
            .find(|(k, _)| k == key)
            .map(|(_, v)| v.clone())
    }

    pub fn insert(&mut self, key: String, value: Option<String>) {
        if let Some(pos) = self.entries.iter().position(|(k, _)| k == &key) {
            self.entries.remove(pos);
        }
        if self.entries.len() >= self.max_entries {
            self.entries.pop_front();
        }
        self.entries.push_back((key, value));
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }
}

/// Builds a stable track cache key from session source and metadata.
pub fn build_track_key(source_app: &str, title: &str, artist: &str, album: &str) -> String {
    format!(
        "{}|{}|{}|{}",
        source_app.trim(),
        title.trim(),
        artist.trim(),
        album.trim()
    )
}

/// Clamps timeline `(position_sec, duration_sec)` so position never exceeds duration when duration > 0.
pub fn clamp_timeline(position_sec: u64, duration_sec: u64) -> (u64, u64) {
    if duration_sec == 0 {
        (position_sec, 0)
    } else {
        (position_sec.min(duration_sec), duration_sec)
    }
}

/// Converts seconds to WinRT 100-nanosecond ticks safely.
pub fn seconds_to_100ns(seconds: u64) -> i64 {
    let ticks = seconds.saturating_mul(10_000_000);
    ticks.min(i64::MAX as u64) as i64
}

pub fn current_timestamp_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

struct MediaMonitorSignal {
    dirty: Mutex<bool>,
    wakeup: Condvar,
    shutdown: AtomicBool,
}

impl MediaMonitorSignal {
    fn new() -> Self {
        Self {
            dirty: Mutex::new(true),
            wakeup: Condvar::new(),
            shutdown: AtomicBool::new(false),
        }
    }

    fn notify_dirty(&self) {
        if let Ok(mut dirty) = self.dirty.lock() {
            *dirty = true;
            self.wakeup.notify_all();
        }
    }
}

pub struct MediaMonitorState {
    signal: Arc<MediaMonitorSignal>,
    worker: Mutex<Option<JoinHandle<()>>>,
}

impl Default for MediaMonitorState {
    fn default() -> Self {
        Self {
            signal: Arc::new(MediaMonitorSignal::new()),
            worker: Mutex::new(None),
        }
    }
}

#[cfg(windows)]
mod win_media {
    use super::{
        build_track_key, clamp_timeline, current_timestamp_ms, seconds_to_100ns, ArtworkCache,
        MediaMonitorSignal, MediaSessionSnapshot, MediaStateChangedPayload, PlaybackStatus,
        MAX_ARTWORK_CACHE_ENTRIES, MEDIA_STATE_CHANGED_EVENT,
    };
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    use std::sync::atomic::Ordering;
    use std::sync::{Arc, Mutex, OnceLock};
    use std::time::Duration;
    use tauri::{AppHandle, Emitter};
    use windows::Foundation::TypedEventHandler;
    use windows::Media::Control::{
        CurrentSessionChangedEventArgs, GlobalSystemMediaTransportControlsSession,
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus, MediaPropertiesChangedEventArgs,
        PlaybackInfoChangedEventArgs, SessionsChangedEventArgs, TimelinePropertiesChangedEventArgs,
    };
    use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference};

    fn artwork_cache() -> &'static Mutex<ArtworkCache> {
        static CACHE: OnceLock<Mutex<ArtworkCache>> = OnceLock::new();
        CACHE.get_or_init(|| Mutex::new(ArtworkCache::new(MAX_ARTWORK_CACHE_ENTRIES)))
    }

    fn map_playback_status(
        status: GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    ) -> PlaybackStatus {
        match status {
            GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing => {
                PlaybackStatus::Playing
            }
            GlobalSystemMediaTransportControlsSessionPlaybackStatus::Paused => {
                PlaybackStatus::Paused
            }
            GlobalSystemMediaTransportControlsSessionPlaybackStatus::Stopped
            | GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed => {
                PlaybackStatus::Stopped
            }
            _ => PlaybackStatus::Unknown,
        }
    }

    fn select_session(
        manager: &GlobalSystemMediaTransportControlsSessionManager,
    ) -> Option<GlobalSystemMediaTransportControlsSession> {
        // Prefer an actively playing session; otherwise prefer Spotify if present, else current session.
        if let Ok(sessions) = manager.GetSessions() {
            let count = sessions.Size().unwrap_or(0);
            let mut spotify_fallback: Option<GlobalSystemMediaTransportControlsSession> = None;

            for i in 0..count {
                if let Ok(session) = sessions.GetAt(i) {
                    let is_playing = session
                        .GetPlaybackInfo()
                        .and_then(|info| info.PlaybackStatus())
                        .map(|s| {
                            s == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing
                        })
                        .unwrap_or(false);
                    if is_playing {
                        return Some(session);
                    }

                    if spotify_fallback.is_none() {
                        let app_id = session
                            .SourceAppUserModelId()
                            .map(|s| s.to_string_lossy().to_lowercase())
                            .unwrap_or_default();
                        if app_id.contains("spotify") {
                            spotify_fallback = Some(session);
                        }
                    }
                }
            }

            if let Some(spotify) = spotify_fallback {
                return Some(spotify);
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

    fn snapshot_from_session(
        session: &GlobalSystemMediaTransportControlsSession,
    ) -> Result<Option<MediaSessionSnapshot>, String> {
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

        let playback_status = session
            .GetPlaybackInfo()
            .and_then(|info| info.PlaybackStatus())
            .map(map_playback_status)
            .unwrap_or(PlaybackStatus::Unknown);
        let is_playing = playback_status == PlaybackStatus::Playing;

        let (raw_pos, raw_dur) = session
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
        let (position_sec, duration_sec) = clamp_timeline(raw_pos, raw_dur);

        let track_key = build_track_key(&source_app, &title, &artist, &album);
        let thumbnail_data_url = {
            let cached = artwork_cache()
                .lock()
                .ok()
                .and_then(|guard| guard.get(&track_key));

            if let Some(hit) = cached {
                hit
            } else {
                let loaded = props
                    .Thumbnail()
                    .ok()
                    .and_then(|thumb_ref| read_thumbnail_data_url(&thumb_ref));
                if let Ok(mut guard) = artwork_cache().lock() {
                    guard.insert(track_key.clone(), loaded.clone());
                }
                loaded
            }
        };

        Ok(Some(MediaSessionSnapshot {
            title,
            artist,
            album,
            playback_status,
            is_playing,
            position_sec,
            duration_sec,
            source_app,
            thumbnail_data_url,
            track_key,
            timestamp_ms: current_timestamp_ms(),
        }))
    }

    pub fn get_current_media_session() -> Result<Option<MediaSessionSnapshot>, String> {
        let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .map_err(|e| format!("failed to request GSMTC session manager: {e}"))?
            .join()
            .map_err(|e| format!("failed to await GSMTC session manager: {e}"))?;

        let Some(session) = select_session(&manager) else {
            return Ok(None);
        };

        snapshot_from_session(&session)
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

    pub fn seek_media(position_sec: u64) -> Result<bool, String> {
        let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .map_err(|e| format!("failed to request GSMTC session manager: {e}"))?
            .join()
            .map_err(|e| format!("failed to await GSMTC session manager: {e}"))?;

        let Some(session) = select_session(&manager) else {
            return Ok(false);
        };

        let duration_sec = session
            .GetTimelineProperties()
            .ok()
            .and_then(|tl| tl.EndTime().ok())
            .map(|d| (d.Duration.max(0) / 10_000_000) as u64)
            .unwrap_or(0);

        let (clamped_pos, _) = clamp_timeline(position_sec, duration_sec);
        let target_100ns = seconds_to_100ns(clamped_pos);

        session
            .TryChangePlaybackPositionAsync(target_100ns)
            .map_err(|e| format!("failed to request media seek: {e}"))?
            .join()
            .map_err(|e| format!("failed to await media seek: {e}"))
    }

    struct AttachedSession {
        app_id: String,
        session: GlobalSystemMediaTransportControlsSession,
        media_props_token: i64,
        playback_info_token: i64,
        timeline_token: i64,
    }

    impl AttachedSession {
        fn detach(self) {
            let _ = self.session.RemoveMediaPropertiesChanged(self.media_props_token);
            let _ = self.session.RemovePlaybackInfoChanged(self.playback_info_token);
            let _ = self.session.RemoveTimelinePropertiesChanged(self.timeline_token);
        }
    }

    fn attach_session_listeners(
        session: GlobalSystemMediaTransportControlsSession,
        signal: &Arc<MediaMonitorSignal>,
    ) -> Option<AttachedSession> {
        let app_id = session
            .SourceAppUserModelId()
            .map(|s| s.to_string_lossy())
            .unwrap_or_default();

        let s1 = Arc::clone(signal);
        let media_props_token = session
            .MediaPropertiesChanged(&TypedEventHandler::<
                GlobalSystemMediaTransportControlsSession,
                MediaPropertiesChangedEventArgs,
            >::new(move |_, _| {
                s1.notify_dirty();
                Ok(())
            }))
            .ok()?;

        let s2 = Arc::clone(signal);
        let playback_info_token = session
            .PlaybackInfoChanged(&TypedEventHandler::<
                GlobalSystemMediaTransportControlsSession,
                PlaybackInfoChangedEventArgs,
            >::new(move |_, _| {
                s2.notify_dirty();
                Ok(())
            }))
            .ok()?;

        let s3 = Arc::clone(signal);
        let timeline_token = session
            .TimelinePropertiesChanged(&TypedEventHandler::<
                GlobalSystemMediaTransportControlsSession,
                TimelinePropertiesChangedEventArgs,
            >::new(move |_, _| {
                s3.notify_dirty();
                Ok(())
            }))
            .ok()?;

        Some(AttachedSession {
            app_id,
            session,
            media_props_token,
            playback_info_token,
            timeline_token,
        })
    }

    pub fn run_event_loop(app: AppHandle, signal: Arc<MediaMonitorSignal>) {
        let Ok(op) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync() else {
            return;
        };
        let Ok(manager) = op.join() else {
            return;
        };

        let s_curr = Arc::clone(&signal);
        let current_session_token = manager
            .CurrentSessionChanged(&TypedEventHandler::<
                GlobalSystemMediaTransportControlsSessionManager,
                CurrentSessionChangedEventArgs,
            >::new(move |_, _| {
                s_curr.notify_dirty();
                Ok(())
            }))
            .ok();

        let s_list = Arc::clone(&signal);
        let sessions_changed_token = manager
            .SessionsChanged(&TypedEventHandler::<
                GlobalSystemMediaTransportControlsSessionManager,
                SessionsChangedEventArgs,
            >::new(move |_, _| {
                s_list.notify_dirty();
                Ok(())
            }))
            .ok();

        let mut attached: Option<AttachedSession> = None;
        let mut last_emitted_key: Option<(String, PlaybackStatus, u64, u64)> = None;

        loop {
            if signal.shutdown.load(Ordering::Acquire) {
                break;
            }

            // Wait until a GSMTC callback or shutdown wakes us
            {
                let mut dirty = match signal.dirty.lock() {
                    Ok(g) => g,
                    Err(p) => p.into_inner(),
                };
                while !*dirty && !signal.shutdown.load(Ordering::Acquire) {
                    dirty = match signal.wakeup.wait(dirty) {
                        Ok(g) => g,
                        Err(p) => p.into_inner(),
                    };
                }
                if signal.shutdown.load(Ordering::Acquire) {
                    break;
                }
                *dirty = false;
            }

            // Brief coalesce delay for bursty WinRT property+playback+timeline callbacks
            std::thread::sleep(Duration::from_millis(60));
            if signal.shutdown.load(Ordering::Acquire) {
                break;
            }

            let selected = select_session(&manager);
            let selected_id = selected.as_ref().map(|s| {
                s.SourceAppUserModelId()
                    .map(|id| id.to_string_lossy())
                    .unwrap_or_default()
            });

            let needs_reattach = match (&attached, &selected_id) {
                (Some(curr), Some(next_id)) => &curr.app_id != next_id,
                (None, Some(_)) => true,
                (Some(_), None) => true,
                (None, None) => false,
            };

            if needs_reattach {
                if let Some(prev) = attached.take() {
                    prev.detach();
                }
                if let Some(next_session) = selected.clone() {
                    attached = attach_session_listeners(next_session, &signal);
                }
            }

            let snapshot = selected
                .as_ref()
                .and_then(|s| snapshot_from_session(s).ok().flatten());

            let next_sig = snapshot.as_ref().map(|s| {
                (
                    s.track_key.clone(),
                    s.playback_status,
                    s.position_sec,
                    s.duration_sec,
                )
            });

            if next_sig != last_emitted_key {
                last_emitted_key = next_sig;
                let payload = MediaStateChangedPayload {
                    session: snapshot,
                    timestamp_ms: current_timestamp_ms(),
                };
                let _ = app.emit(MEDIA_STATE_CHANGED_EVENT, &payload);
            }
        }

        if let Some(prev) = attached.take() {
            prev.detach();
        }
        if let Some(tok) = current_session_token {
            let _ = manager.RemoveCurrentSessionChanged(tok);
        }
        if let Some(tok) = sessions_changed_token {
            let _ = manager.RemoveSessionsChanged(tok);
        }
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

pub fn seek_media(position_sec: u64) -> Result<bool, String> {
    #[cfg(windows)]
    {
        win_media::seek_media(position_sec)
    }
    #[cfg(not(windows))]
    {
        let _ = position_sec;
        Ok(false)
    }
}

pub fn notify_media_dirty(app: &AppHandle) {
    let state = app.state::<MediaMonitorState>();
    state.signal.notify_dirty();
}

pub fn start_media_monitor(app: &AppHandle) {
    let state = app.state::<MediaMonitorState>();
    let mut worker_slot = match state.worker.lock() {
        Ok(g) => g,
        Err(p) => p.into_inner(),
    };
    if worker_slot.is_some() {
        return;
    }

    let signal = Arc::clone(&state.signal);
    let app_handle = app.clone();

    let handle = thread::Builder::new()
        .name("vortex-media-monitor".to_string())
        .spawn(move || {
            #[cfg(windows)]
            win_media::run_event_loop(app_handle, signal);

            #[cfg(not(windows))]
            {
                let _ = (app_handle, signal);
            }
        });

    if let Ok(join_handle) = handle {
        *worker_slot = Some(join_handle);
    }
}

pub fn shutdown_media_monitor(app: &AppHandle) {
    let state = app.state::<MediaMonitorState>();
    state.signal.shutdown.store(true, Ordering::Release);
    state.signal.wakeup.notify_all();

    let maybe_handle = {
        let mut slot = match state.worker.lock() {
            Ok(g) => g,
            Err(p) => p.into_inner(),
        };
        slot.take()
    };

    if let Some(handle) = maybe_handle {
        let _ = handle.join();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn media_snapshot_serializes_expected_fields() {
        let snap = MediaSessionSnapshot {
            title: "Timeless".to_string(),
            artist: "The Weeknd".to_string(),
            album: "Hurry Up Tomorrow".to_string(),
            playback_status: PlaybackStatus::Playing,
            is_playing: true,
            position_sec: 42,
            duration_sec: 256,
            source_app: "Spotify.exe".to_string(),
            thumbnail_data_url: Some("data:image/png;base64,AAA=".to_string()),
            track_key: build_track_key(
                "Spotify.exe",
                "Timeless",
                "The Weeknd",
                "Hurry Up Tomorrow",
            ),
            timestamp_ms: 1_700_000_000_000,
        };

        let json = serde_json::to_value(&snap).expect("snapshot should serialize");
        assert_eq!(json["title"], "Timeless");
        assert_eq!(json["playback_status"], "PLAYING");
        assert_eq!(json["is_playing"], true);
        assert_eq!(json["position_sec"], 42);
        assert_eq!(json["duration_sec"], 256);
    }

    #[test]
    fn timeline_clamping_and_tick_conversion_respect_bounds() {
        assert_eq!(clamp_timeline(45, 200), (45, 200));
        assert_eq!(clamp_timeline(300, 200), (200, 200));
        assert_eq!(clamp_timeline(15, 0), (15, 0));
        assert_eq!(seconds_to_100ns(12), 120_000_000);
        assert_eq!(seconds_to_100ns(u64::MAX), i64::MAX);
    }

    #[test]
    fn artwork_cache_hits_updates_and_evicts_oldest() {
        let mut cache = ArtworkCache::new(2);
        assert!(cache.is_empty());

        cache.insert("k1".to_string(), Some("data:image/png;base64,1".to_string()));
        cache.insert("k2".to_string(), None);
        assert_eq!(cache.len(), 2);
        assert_eq!(
            cache.get("k1"),
            Some(Some("data:image/png;base64,1".to_string()))
        );
        assert_eq!(cache.get("k2"), Some(None));

        // Inserting k3 evicts oldest entry k1
        cache.insert("k3".to_string(), Some("data:image/jpeg;base64,3".to_string()));
        assert_eq!(cache.len(), 2);
        assert_eq!(cache.get("k1"), None);
        assert_eq!(
            cache.get("k3"),
            Some(Some("data:image/jpeg;base64,3".to_string()))
        );
    }
}
