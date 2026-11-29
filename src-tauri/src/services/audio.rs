use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

pub const AUDIO_STATE_CHANGED_EVENT: &str = "audio://state-changed";
const AUDIO_POLL_INTERVAL_MS: u64 = 2_000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AudioDeviceInfo {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AudioSessionInfo {
    pub id: String,
    pub pid: u32,
    pub name: String,
    /// Scalar volume in `[0.0, 1.0]`.
    pub volume: f32,
    pub muted: bool,
    pub is_active: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AudioSnapshot {
    /// Master scalar volume in `[0.0, 1.0]`.
    pub master_volume: f32,
    pub master_muted: bool,
    pub output_device_name: String,
    pub output_devices: Vec<AudioDeviceInfo>,
    pub mic_muted: bool,
    pub mic_available: bool,
    pub sessions: Vec<AudioSessionInfo>,
    pub timestamp_ms: u64,
}

impl Default for AudioSnapshot {
    fn default() -> Self {
        Self {
            master_volume: 0.5,
            master_muted: false,
            output_device_name: "Default Audio".to_string(),
            output_devices: Vec::new(),
            mic_muted: false,
            mic_available: false,
            sessions: Vec::new(),
            timestamp_ms: 0,
        }
    }
}

/// Clamps any scalar volume value safely into `[0.0, 1.0]`.
pub fn clamp_volume_scalar(value: f32) -> f32 {
    if !value.is_finite() {
        return 0.0;
    }
    let clamped = value.clamp(0.0, 1.0);
    (clamped * 1000.0).round() / 1000.0
}

/// Formats an executable path into a clean app display name (e.g. `C:\...\spotify.exe` -> `Spotify`).
pub fn format_process_display_name(exe_path: &str) -> String {
    let filename = exe_path
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or(exe_path)
        .trim();
    let stem = filename
        .strip_suffix(".exe")
        .or_else(|| filename.strip_suffix(".EXE"))
        .unwrap_or(filename);

    if stem.is_empty() {
        return "App".to_string();
    }

    match stem.to_ascii_lowercase().as_str() {
        "msedge" => "Edge".to_string(),
        "chrome" => "Chrome".to_string(),
        "firefox" => "Firefox".to_string(),
        "spotify" => "Spotify".to_string(),
        "discord" => "Discord".to_string(),
        "vlc" => "VLC".to_string(),
        "code" => "VS Code".to_string(),
        _ => {
            let mut chars = stem.chars();
            match chars.next() {
                Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
                None => "App".to_string(),
            }
        }
    }
}

pub fn current_timestamp_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Debug, PartialEq, Eq)]
struct AudioChangeSignature {
    master_vol_milli: u32,
    master_muted: bool,
    output_device_name: String,
    mic_muted: bool,
    mic_available: bool,
    sessions: Vec<(u32, u32, bool, bool)>,
}

fn snapshot_signature(s: &AudioSnapshot) -> AudioChangeSignature {
    AudioChangeSignature {
        master_vol_milli: (clamp_volume_scalar(s.master_volume) * 1000.0).round() as u32,
        master_muted: s.master_muted,
        output_device_name: s.output_device_name.clone(),
        mic_muted: s.mic_muted,
        mic_available: s.mic_available,
        sessions: s
            .sessions
            .iter()
            .map(|sess| {
                (
                    sess.pid,
                    (clamp_volume_scalar(sess.volume) * 1000.0).round() as u32,
                    sess.muted,
                    sess.is_active,
                )
            })
            .collect(),
    }
}

struct AudioMonitorSignal {
    visible: Mutex<bool>,
    dirty: Mutex<bool>,
    wakeup: Condvar,
    shutdown: AtomicBool,
}

impl AudioMonitorSignal {
    fn new() -> Self {
        Self {
            visible: Mutex::new(true),
            dirty: Mutex::new(true),
            wakeup: Condvar::new(),
            shutdown: AtomicBool::new(false),
        }
    }

    fn notify_dirty(&self) {
        if let Ok(mut d) = self.dirty.lock() {
            *d = true;
            self.wakeup.notify_all();
        }
    }
}

pub struct AudioMonitorState {
    signal: Arc<AudioMonitorSignal>,
    worker: Mutex<Option<JoinHandle<()>>>,
}

impl Default for AudioMonitorState {
    fn default() -> Self {
        Self {
            signal: Arc::new(AudioMonitorSignal::new()),
            worker: Mutex::new(None),
        }
    }
}

#[cfg(windows)]
mod win_audio {
    use super::{
        clamp_volume_scalar, current_timestamp_ms, format_process_display_name, AudioDeviceInfo,
        AudioSessionInfo, AudioSnapshot,
    };
    use std::collections::HashMap;
    use windows::core::{Interface, PWSTR};
    use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eCapture, eConsole, eRender, AudioSessionStateActive, AudioSessionStateExpired,
        IAudioSessionControl2, IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator,
        ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
        COINIT_MULTITHREADED, STGM_READ,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };

    struct ComGuard {
        should_uninit: bool,
    }

    impl ComGuard {
        fn enter() -> Self {
            let hr = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
            Self {
                should_uninit: hr.is_ok(),
            }
        }
    }

    impl Drop for ComGuard {
        fn drop(&mut self) {
            if self.should_uninit {
                unsafe { CoUninitialize() };
            }
        }
    }

    fn device_id(device: &IMMDevice) -> String {
        unsafe {
            match device.GetId() {
                Ok(pwstr) => {
                    let s = pwstr.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(pwstr.0 as *const _));
                    s
                }
                Err(_) => String::new(),
            }
        }
    }

    fn device_friendly_name(device: &IMMDevice) -> String {
        unsafe {
            let Ok(store) = device.OpenPropertyStore(STGM_READ) else {
                return "Audio Device".to_string();
            };
            let Ok(prop) = store.GetValue(&PKEY_Device_FriendlyName) else {
                return "Audio Device".to_string();
            };
            let name = prop.to_string();
            if name.trim().is_empty() {
                "Audio Device".to_string()
            } else {
                name
            }
        }
    }

    fn process_name_for_pid(pid: u32) -> String {
        if pid == 0 {
            return "System Sounds".to_string();
        }
        unsafe {
            let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                return format!("App ({pid})");
            };
            let mut buf = vec![0u16; 512];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                handle,
                PROCESS_NAME_WIN32,
                PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok();
            let _ = CloseHandle(handle);

            if ok && len > 0 {
                let full_path = String::from_utf16_lossy(&buf[..len as usize]);
                format_process_display_name(&full_path)
            } else {
                format!("App ({pid})")
            }
        }
    }

    fn create_enumerator() -> Result<IMMDeviceEnumerator, String> {
        unsafe {
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .map_err(|e| format!("failed to create IMMDeviceEnumerator: {e}"))
        }
    }

    fn enumerate_sessions(default_render: &IMMDevice) -> Vec<AudioSessionInfo> {
        unsafe {
            let Ok(mgr) = default_render.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
                return Vec::new();
            };
            let Ok(enumerator) = mgr.GetSessionEnumerator() else {
                return Vec::new();
            };
            let count = enumerator.GetCount().unwrap_or(0);
            let mut by_pid: HashMap<u32, AudioSessionInfo> = HashMap::new();

            for i in 0..count {
                let Ok(ctrl) = enumerator.GetSession(i) else {
                    continue;
                };
                let state = ctrl.GetState().unwrap_or(AudioSessionStateExpired);
                if state == AudioSessionStateExpired {
                    continue;
                }
                let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                    continue;
                };
                if ctrl2.IsSystemSoundsSession().is_ok() {
                    continue;
                }
                let pid = ctrl2.GetProcessId().unwrap_or(0);
                if pid == 0 {
                    continue;
                }
                let Ok(simple_vol) = ctrl.cast::<ISimpleAudioVolume>() else {
                    continue;
                };
                let volume = clamp_volume_scalar(simple_vol.GetMasterVolume().unwrap_or(1.0));
                let muted = simple_vol
                    .GetMute()
                    .map(|b| b.as_bool())
                    .unwrap_or(false);
                let is_active = state == AudioSessionStateActive;

                by_pid
                    .entry(pid)
                    .and_modify(|existing| {
                        if is_active {
                            existing.is_active = true;
                            existing.volume = volume;
                            existing.muted = muted;
                        }
                    })
                    .or_insert_with(|| AudioSessionInfo {
                        id: format!("pid-{pid}"),
                        pid,
                        name: process_name_for_pid(pid),
                        volume,
                        muted,
                        is_active,
                    });
            }

            let mut list: Vec<AudioSessionInfo> = by_pid.into_values().collect();
            list.sort_by(|a, b| {
                b.is_active
                    .cmp(&a.is_active)
                    .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            });
            list
        }
    }

    pub fn get_audio_snapshot() -> Result<AudioSnapshot, String> {
        let _com = ComGuard::enter();
        let enumerator = create_enumerator()?;

        let default_render = unsafe {
            enumerator
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .map_err(|e| format!("no default audio output device: {e}"))?
        };
        let default_id = device_id(&default_render);
        let output_device_name = device_friendly_name(&default_render);

        let endpoint_vol = unsafe {
            default_render
                .Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
                .map_err(|e| format!("failed to activate IAudioEndpointVolume: {e}"))?
        };
        let master_volume = unsafe {
            clamp_volume_scalar(
                endpoint_vol
                    .GetMasterVolumeLevelScalar()
                    .unwrap_or(0.5),
            )
        };
        let master_muted = unsafe {
            endpoint_vol
                .GetMute()
                .map(|b| b.as_bool())
                .unwrap_or(false)
        };

        // List active playback devices
        let mut output_devices = Vec::new();
        if let Ok(collection) = unsafe { enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE) }
        {
            let count = unsafe { collection.GetCount().unwrap_or(0) };
            for i in 0..count {
                if let Ok(dev) = unsafe { collection.Item(i) } {
                    let id = device_id(&dev);
                    let name = device_friendly_name(&dev);
                    output_devices.push(AudioDeviceInfo {
                        is_default: id == default_id,
                        id,
                        name,
                    });
                }
            }
        }

        // Default microphone (capture endpoint)
        let (mic_available, mic_muted) =
            match unsafe { enumerator.GetDefaultAudioEndpoint(eCapture, eConsole) } {
                Ok(cap) => match unsafe { cap.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None) } {
                    Ok(cap_vol) => {
                        let muted = unsafe { cap_vol.GetMute().map(|b| b.as_bool()).unwrap_or(false) };
                        (true, muted)
                    }
                    Err(_) => (false, false),
                },
                Err(_) => (false, false),
            };

        let sessions = enumerate_sessions(&default_render);

        Ok(AudioSnapshot {
            master_volume,
            master_muted,
            output_device_name,
            output_devices,
            mic_muted,
            mic_available,
            sessions,
            timestamp_ms: current_timestamp_ms(),
        })
    }

    pub fn set_master_volume(volume: f32) -> Result<f32, String> {
        let _com = ComGuard::enter();
        let clamped = clamp_volume_scalar(volume);
        let enumerator = create_enumerator()?;
        let default_render = unsafe {
            enumerator
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .map_err(|e| format!("no default audio output device: {e}"))?
        };
        let endpoint_vol = unsafe {
            default_render
                .Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
                .map_err(|e| format!("failed to activate IAudioEndpointVolume: {e}"))?
        };
        unsafe {
            endpoint_vol
                .SetMasterVolumeLevelScalar(clamped, std::ptr::null())
                .map_err(|e| format!("failed to set master volume: {e}"))?;
            if clamped > 0.0 {
                let _ = endpoint_vol.SetMute(false, std::ptr::null());
            }
        }
        Ok(clamped)
    }

    pub fn set_master_mute(muted: bool) -> Result<bool, String> {
        let _com = ComGuard::enter();
        let enumerator = create_enumerator()?;
        let default_render = unsafe {
            enumerator
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .map_err(|e| format!("no default audio output device: {e}"))?
        };
        let endpoint_vol = unsafe {
            default_render
                .Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
                .map_err(|e| format!("failed to activate IAudioEndpointVolume: {e}"))?
        };
        unsafe {
            endpoint_vol
                .SetMute(muted, std::ptr::null())
                .map_err(|e| format!("failed to set master mute: {e}"))?;
        }
        Ok(muted)
    }

    pub fn set_mic_mute(muted: bool) -> Result<bool, String> {
        let _com = ComGuard::enter();
        let enumerator = create_enumerator()?;
        let default_capture = unsafe {
            enumerator
                .GetDefaultAudioEndpoint(eCapture, eConsole)
                .map_err(|e| format!("no default microphone endpoint: {e}"))?
        };
        let endpoint_vol = unsafe {
            default_capture
                .Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
                .map_err(|e| format!("failed to activate microphone IAudioEndpointVolume: {e}"))?
        };
        unsafe {
            endpoint_vol
                .SetMute(muted, std::ptr::null())
                .map_err(|e| format!("failed to set microphone mute: {e}"))?;
        }
        Ok(muted)
    }

    pub fn set_app_volume(pid: u32, volume: f32) -> Result<f32, String> {
        let _com = ComGuard::enter();
        let clamped = clamp_volume_scalar(volume);
        let enumerator = create_enumerator()?;
        let default_render = unsafe {
            enumerator
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .map_err(|e| format!("no default audio output device: {e}"))?
        };
        let mgr = unsafe {
            default_render
                .Activate::<IAudioSessionManager2>(CLSCTX_ALL, None)
                .map_err(|e| format!("failed to activate IAudioSessionManager2: {e}"))?
        };
        let sessions = unsafe {
            mgr.GetSessionEnumerator()
                .map_err(|e| format!("failed to get session enumerator: {e}"))?
        };
        let count = unsafe { sessions.GetCount().unwrap_or(0) };
        let mut updated = false;

        for i in 0..count {
            if let Ok(ctrl) = unsafe { sessions.GetSession(i) } {
                if let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() {
                    if unsafe { ctrl2.GetProcessId().unwrap_or(0) } == pid {
                        if let Ok(simple) = ctrl.cast::<ISimpleAudioVolume>() {
                            unsafe {
                                let _ = simple.SetMasterVolume(clamped, std::ptr::null());
                                if clamped > 0.0 {
                                    let _ = simple.SetMute(false, std::ptr::null());
                                }
                            }
                            updated = true;
                        }
                    }
                }
            }
        }

        if updated {
            Ok(clamped)
        } else {
            Err(format!("audio session for pid {pid} not found"))
        }
    }

    pub fn set_app_mute(pid: u32, muted: bool) -> Result<bool, String> {
        let _com = ComGuard::enter();
        let enumerator = create_enumerator()?;
        let default_render = unsafe {
            enumerator
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .map_err(|e| format!("no default audio output device: {e}"))?
        };
        let mgr = unsafe {
            default_render
                .Activate::<IAudioSessionManager2>(CLSCTX_ALL, None)
                .map_err(|e| format!("failed to activate IAudioSessionManager2: {e}"))?
        };
        let sessions = unsafe {
            mgr.GetSessionEnumerator()
                .map_err(|e| format!("failed to get session enumerator: {e}"))?
        };
        let count = unsafe { sessions.GetCount().unwrap_or(0) };
        let mut updated = false;

        for i in 0..count {
            if let Ok(ctrl) = unsafe { sessions.GetSession(i) } {
                if let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() {
                    if unsafe { ctrl2.GetProcessId().unwrap_or(0) } == pid {
                        if let Ok(simple) = ctrl.cast::<ISimpleAudioVolume>() {
                            unsafe {
                                let _ = simple.SetMute(muted, std::ptr::null());
                            }
                            updated = true;
                        }
                    }
                }
            }
        }

        if updated {
            Ok(muted)
        } else {
            Err(format!("audio session for pid {pid} not found"))
        }
    }
}

pub fn get_audio_snapshot() -> Result<AudioSnapshot, String> {
    #[cfg(windows)]
    {
        win_audio::get_audio_snapshot()
    }
    #[cfg(not(windows))]
    {
        Ok(AudioSnapshot::default())
    }
}

pub fn set_master_volume(volume: f32) -> Result<f32, String> {
    #[cfg(windows)]
    {
        win_audio::set_master_volume(volume)
    }
    #[cfg(not(windows))]
    {
        Ok(clamp_volume_scalar(volume))
    }
}

pub fn set_master_mute(muted: bool) -> Result<bool, String> {
    #[cfg(windows)]
    {
        win_audio::set_master_mute(muted)
    }
    #[cfg(not(windows))]
    {
        Ok(muted)
    }
}

pub fn set_mic_mute(muted: bool) -> Result<bool, String> {
    #[cfg(windows)]
    {
        win_audio::set_mic_mute(muted)
    }
    #[cfg(not(windows))]
    {
        Ok(muted)
    }
}

pub fn set_app_volume(pid: u32, volume: f32) -> Result<f32, String> {
    #[cfg(windows)]
    {
        win_audio::set_app_volume(pid, volume)
    }
    #[cfg(not(windows))]
    {
        let _ = pid;
        Ok(clamp_volume_scalar(volume))
    }
}

pub fn set_app_mute(pid: u32, muted: bool) -> Result<bool, String> {
    #[cfg(windows)]
    {
        win_audio::set_app_mute(pid, muted)
    }
    #[cfg(not(windows))]
    {
        let _ = pid;
        Ok(muted)
    }
}

pub fn notify_audio_dirty(app: &AppHandle) {
    let state = app.state::<AudioMonitorState>();
    state.signal.notify_dirty();
}

pub fn notify_visibility_change(app: &AppHandle, visible: bool) {
    let state = app.state::<AudioMonitorState>();
    let mut vis = match state.signal.visible.lock() {
        Ok(g) => g,
        Err(p) => p.into_inner(),
    };
    if *vis != visible {
        *vis = visible;
        state.signal.wakeup.notify_all();
    }
}

pub fn start_audio_monitor(app: &AppHandle) {
    let state = app.state::<AudioMonitorState>();
    let mut slot = match state.worker.lock() {
        Ok(g) => g,
        Err(p) => p.into_inner(),
    };
    if slot.is_some() {
        return;
    }

    let signal = Arc::clone(&state.signal);
    let app_handle = app.clone();

    let handle = thread::Builder::new()
        .name("vortex-audio-monitor".to_string())
        .spawn(move || {
            let mut last_sig: Option<AudioChangeSignature> = None;

            loop {
                if signal.shutdown.load(Ordering::Acquire) {
                    break;
                }

                // Pause background WASAPI polling completely while in BUMP or HIDDEN mode
                let is_visible = {
                    let mut vis = match signal.visible.lock() {
                        Ok(g) => g,
                        Err(p) => p.into_inner(),
                    };
                    while !*vis && !signal.shutdown.load(Ordering::Acquire) {
                        vis = match signal.wakeup.wait(vis) {
                            Ok(g) => g,
                            Err(p) => p.into_inner(),
                        };
                    }
                    *vis
                };

                if signal.shutdown.load(Ordering::Acquire) {
                    break;
                }

                if is_visible {
                    if let Ok(snap) = get_audio_snapshot() {
                        let sig = snapshot_signature(&snap);
                        if last_sig.as_ref() != Some(&sig) {
                            last_sig = Some(sig);
                            let _ = app_handle.emit(AUDIO_STATE_CHANGED_EVENT, &snap);
                        }
                    }
                }

                let mut dirty = match signal.dirty.lock() {
                    Ok(g) => g,
                    Err(p) => p.into_inner(),
                };
                *dirty = false;
                if signal.shutdown.load(Ordering::Acquire) {
                    break;
                }
                drop(
                    signal
                        .wakeup
                        .wait_timeout(dirty, Duration::from_millis(AUDIO_POLL_INTERVAL_MS)),
                );
            }
        });

    if let Ok(join_handle) = handle {
        *slot = Some(join_handle);
    }
}

pub fn shutdown_audio_monitor(app: &AppHandle) {
    let state = app.state::<AudioMonitorState>();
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
    fn volume_scalar_clamps_bounds_and_non_finite() {
        assert_eq!(clamp_volume_scalar(-0.5), 0.0);
        assert_eq!(clamp_volume_scalar(0.0), 0.0);
        assert_eq!(clamp_volume_scalar(0.6423), 0.642);
        assert_eq!(clamp_volume_scalar(1.5), 1.0);
        assert_eq!(clamp_volume_scalar(f32::NAN), 0.0);
        assert_eq!(clamp_volume_scalar(f32::INFINITY), 0.0);
    }

    #[test]
    fn process_display_name_formats_common_and_custom_apps() {
        assert_eq!(
            format_process_display_name(r"C:\Users\Lenovo\AppData\Roaming\Spotify\Spotify.exe"),
            "Spotify"
        );
        assert_eq!(
            format_process_display_name(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
            "Edge"
        );
        assert_eq!(format_process_display_name("obsidian.exe"), "Obsidian");
    }

    #[test]
    fn audio_session_and_snapshot_serialize_cleanly() {
        let snap = AudioSnapshot {
            master_volume: 0.72,
            master_muted: false,
            output_device_name: "Speakers (Realtek Audio)".to_string(),
            output_devices: vec![AudioDeviceInfo {
                id: "dev-1".to_string(),
                name: "Speakers (Realtek Audio)".to_string(),
                is_default: true,
            }],
            mic_muted: true,
            mic_available: true,
            sessions: vec![AudioSessionInfo {
                id: "pid-1234".to_string(),
                pid: 1234,
                name: "Spotify".to_string(),
                volume: 0.8,
                muted: false,
                is_active: true,
            }],
            timestamp_ms: 1_700_000_000_000,
        };

        let val = serde_json::to_value(&snap).expect("audio snapshot should serialize");
        assert_eq!(val["output_device_name"], "Speakers (Realtek Audio)");
        assert_eq!(val["mic_muted"], true);
        assert_eq!(val["sessions"][0]["name"], "Spotify");
        assert_eq!(val["sessions"][0]["pid"], 1234);
    }
}
