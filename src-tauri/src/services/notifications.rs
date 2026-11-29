use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

pub const NOTIFICATION_RECEIVED_EVENT: &str = "notification://received";
pub const MAX_NOTIFICATION_HISTORY: usize = 50;

/// Win32 `APPMODEL_ERROR_NO_PACKAGE` (0x80073D54 as signed i32) returned when
/// an unpackaged desktop binary requests WinRT `UserNotificationListener`.
pub const HRESULT_APPMODEL_NO_PACKAGE: i32 = -2147009196; // 0x80073D54_u32 as i32

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum NotificationPriority {
    Critical,
    High,
    Normal,
    Low,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum NotificationSource {
    WindowsExternal,
    VortexInternal,
    SystemTelemetry,
    Media,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum NotificationCaptureMode {
    ExternalActive,
    LocalFallback,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum NotificationAccessStatus {
    Allowed,
    Denied,
    Unspecified,
    UnsupportedNoPackageIdentity,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NotificationItem {
    pub id: String,
    pub app_name: String,
    pub title: String,
    pub body: String,
    pub priority: NotificationPriority,
    pub source: NotificationSource,
    pub created_at_ms: u64,
    pub expires_at_ms: Option<u64>,
    pub read: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NotificationStatusSnapshot {
    pub mode: NotificationCaptureMode,
    pub access_status: NotificationAccessStatus,
    pub external_capture_active: bool,
    pub reason: String,
    pub total_count: usize,
    pub unread_count: usize,
}

/// Bounded, in-memory notification history (newest first, capped at `max_items`).
#[derive(Debug)]
pub struct NotificationHistory {
    max_items: usize,
    items: VecDeque<NotificationItem>,
}

impl Default for NotificationHistory {
    fn default() -> Self {
        Self::new(MAX_NOTIFICATION_HISTORY)
    }
}

impl NotificationHistory {
    pub fn new(max_items: usize) -> Self {
        Self {
            max_items: max_items.max(1),
            items: VecDeque::new(),
        }
    }

    pub fn prune_expired(&mut self, now_ms: u64) -> usize {
        let before = self.items.len();
        self.items
            .retain(|item| item.expires_at_ms.map(|exp| exp > now_ms).unwrap_or(true));
        before.saturating_sub(self.items.len())
    }

    /// Inserts or updates a notification at the front of the history, returning `true` if newly added.
    pub fn push(&mut self, item: NotificationItem, now_ms: u64) -> bool {
        self.prune_expired(now_ms);
        if item.expires_at_ms.map(|exp| exp <= now_ms).unwrap_or(false) {
            return false;
        }

        let is_new = if let Some(pos) = self.items.iter().position(|existing| existing.id == item.id)
        {
            self.items.remove(pos);
            false
        } else {
            true
        };

        self.items.push_front(item);
        while self.items.len() > self.max_items {
            self.items.pop_back();
        }
        is_new
    }

    pub fn dismiss(&mut self, id: &str) -> bool {
        if let Some(pos) = self.items.iter().position(|item| item.id == id) {
            self.items.remove(pos);
            true
        } else {
            false
        }
    }

    pub fn clear(&mut self) -> usize {
        let count = self.items.len();
        self.items.clear();
        count
    }

    pub fn list(&mut self, now_ms: u64) -> Vec<NotificationItem> {
        self.prune_expired(now_ms);
        self.items.iter().cloned().collect()
    }

    pub fn len(&self) -> usize {
        self.items.len()
    }

    pub fn is_empty(&self) -> bool {
        self.items.is_empty()
    }

    pub fn unread_count(&self) -> usize {
        self.items.iter().filter(|item| !item.read).count()
    }
}

pub fn current_timestamp_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Maps a WinRT access-status probe outcome into a structured capture mode and reason string.
pub fn resolve_access_decision(
    status: NotificationAccessStatus,
    detail: Option<&str>,
) -> (NotificationCaptureMode, bool, String) {
    match status {
        NotificationAccessStatus::Allowed => (
            NotificationCaptureMode::ExternalActive,
            true,
            "Windows UserNotificationListener active".to_string(),
        ),
        NotificationAccessStatus::UnsupportedNoPackageIdentity => (
            NotificationCaptureMode::LocalFallback,
            false,
            detail
                .map(|d| d.to_string())
                .unwrap_or_else(|| {
                    "Unpackaged build lacks MSIX package identity; running in local mode"
                        .to_string()
                }),
        ),
        NotificationAccessStatus::Denied => (
            NotificationCaptureMode::LocalFallback,
            false,
            "Windows notification access denied by user/system settings; running in local mode"
                .to_string(),
        ),
        NotificationAccessStatus::Unspecified => (
            NotificationCaptureMode::LocalFallback,
            false,
            detail
                .map(|d| d.to_string())
                .unwrap_or_else(|| {
                    "Windows notification listener access unspecified; running in local mode"
                        .to_string()
                }),
        ),
    }
}

struct NotificationShared {
    history: Mutex<NotificationHistory>,
    access_status: Mutex<(NotificationCaptureMode, NotificationAccessStatus, bool, String)>,
    dirty: Mutex<bool>,
    wakeup: Condvar,
    shutdown: AtomicBool,
}

impl Default for NotificationShared {
    fn default() -> Self {
        let (mode, active, reason) =
            resolve_access_decision(NotificationAccessStatus::Unspecified, None);
        Self {
            history: Mutex::new(NotificationHistory::default()),
            access_status: Mutex::new((
                mode,
                NotificationAccessStatus::Unspecified,
                active,
                reason,
            )),
            dirty: Mutex::new(false),
            wakeup: Condvar::new(),
            shutdown: AtomicBool::new(false),
        }
    }
}

impl NotificationShared {
    fn set_access(&self, status: NotificationAccessStatus, detail: Option<&str>) {
        let (mode, active, reason) = resolve_access_decision(status, detail);
        if let Ok(mut guard) = self.access_status.lock() {
            *guard = (mode, status, active, reason);
        }
    }

    fn notify_dirty(&self) {
        if let Ok(mut d) = self.dirty.lock() {
            *d = true;
            self.wakeup.notify_all();
        }
    }
}

pub struct NotificationCenterState {
    shared: Arc<NotificationShared>,
    worker: Mutex<Option<JoinHandle<()>>>,
}

impl Default for NotificationCenterState {
    fn default() -> Self {
        Self {
            shared: Arc::new(NotificationShared::default()),
            worker: Mutex::new(None),
        }
    }
}

#[cfg(windows)]
mod win_notifications {
    use super::{
        current_timestamp_ms, NotificationAccessStatus, NotificationItem, NotificationPriority,
        NotificationShared, NotificationSource, HRESULT_APPMODEL_NO_PACKAGE,
        NOTIFICATION_RECEIVED_EVENT,
    };
    use std::collections::HashSet;
    use std::sync::atomic::Ordering;
    use std::sync::Arc;
    use tauri::{AppHandle, Emitter};
    use windows::Foundation::TypedEventHandler;
    use windows::UI::Notifications::{
        KnownNotificationBindings, NotificationKinds, UserNotificationChangedEventArgs,
    };
    use windows::UI::Notifications::Management::{
        UserNotificationListener, UserNotificationListenerAccessStatus,
    };

    /// Probes whether this process can acquire Windows `UserNotificationListener` access.
    pub fn probe_listener() -> (Option<UserNotificationListener>, NotificationAccessStatus, Option<String>)
    {
        let listener = match UserNotificationListener::Current() {
            Ok(l) => l,
            Err(e) => {
                if e.code().0 == HRESULT_APPMODEL_NO_PACKAGE {
                    return (
                        None,
                        NotificationAccessStatus::UnsupportedNoPackageIdentity,
                        Some(
                            "Unpackaged build lacks MSIX package identity (APPMODEL_ERROR_NO_PACKAGE); using local mode"
                                .to_string(),
                        ),
                    );
                }
                return (
                    None,
                    NotificationAccessStatus::Unspecified,
                    Some(format!("UserNotificationListener unavailable: {e}")),
                );
            }
        };

        let access = match listener.RequestAccessAsync().and_then(|op| op.join()) {
            Ok(status) => status,
            Err(e) => {
                if e.code().0 == HRESULT_APPMODEL_NO_PACKAGE {
                    return (
                        None,
                        NotificationAccessStatus::UnsupportedNoPackageIdentity,
                        Some(
                            "RequestAccessAsync denied due to missing MSIX package identity (APPMODEL_ERROR_NO_PACKAGE); using local mode"
                                .to_string(),
                        ),
                    );
                }
                return (
                    None,
                    NotificationAccessStatus::Unspecified,
                    Some(format!("RequestAccessAsync failed: {e}")),
                );
            }
        };

        match access {
            UserNotificationListenerAccessStatus::Allowed => {
                (Some(listener), NotificationAccessStatus::Allowed, None)
            }
            UserNotificationListenerAccessStatus::Denied => {
                (None, NotificationAccessStatus::Denied, None)
            }
            _ => (None, NotificationAccessStatus::Unspecified, None),
        }
    }

    fn fetch_external_toasts(listener: &UserNotificationListener) -> Vec<NotificationItem> {
        let Ok(op) = listener.GetNotificationsAsync(NotificationKinds::Toast) else {
            return Vec::new();
        };
        let Ok(list) = op.join() else {
            return Vec::new();
        };

        let count = list.Size().unwrap_or(0);
        let mut results = Vec::new();

        for i in 0..count {
            let Ok(notif) = list.GetAt(i) else {
                continue;
            };
            let win_id = notif.Id().unwrap_or(0);
            let app_name = notif
                .AppInfo()
                .and_then(|info| info.DisplayInfo())
                .and_then(|disp| disp.DisplayName())
                .ok()
                .map(|s| s.to_string_lossy())
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "Windows".to_string());

            let (title, body) = notif
                .Notification()
                .and_then(|n| n.Visual())
                .and_then(|v| {
                    let binding_name = KnownNotificationBindings::ToastGeneric()?;
                    v.GetBinding(&binding_name)
                })
                .and_then(|binding| binding.GetTextElements())
                .map(|elements| {
                    let len = elements.Size().unwrap_or(0);
                    let mut texts = Vec::new();
                    for idx in 0..len {
                        if let Ok(el) = elements.GetAt(idx) {
                            if let Ok(t) = el.Text() {
                                let s = t.to_string_lossy();
                                if !s.trim().is_empty() {
                                    texts.push(s);
                                }
                            }
                        }
                    }
                    let title = texts.first().cloned().unwrap_or_else(|| app_name.clone());
                    let body = if texts.len() > 1 {
                        texts[1..].join(" ")
                    } else {
                        String::new()
                    };
                    (title, body)
                })
                .unwrap_or_else(|_| (app_name.clone(), String::new()));

            let created_at_ms = current_timestamp_ms();

            results.push(NotificationItem {
                id: format!("win-toast-{win_id}"),
                app_name,
                title,
                body,
                priority: NotificationPriority::Normal,
                source: NotificationSource::WindowsExternal,
                created_at_ms,
                expires_at_ms: None,
                read: false,
            });
        }

        results
    }

    pub fn run_listener_loop(app: AppHandle, shared: Arc<NotificationShared>) {
        let (maybe_listener, access_status, detail) = probe_listener();
        shared.set_access(access_status, detail.as_deref());

        let Some(listener) = maybe_listener else {
            eprintln!(
                "[VORTEX][notifications] External capture inactive ({access_status:?}): {}",
                detail.as_deref().unwrap_or("falling back to local notification pipeline")
            );
            return;
        };

        let s_cb = Arc::clone(&shared);
        let token = listener
            .NotificationChanged(&TypedEventHandler::<
                UserNotificationListener,
                UserNotificationChangedEventArgs,
            >::new(move |_, _| {
                s_cb.notify_dirty();
                Ok(())
            }))
            .ok();

        let mut seen_ids: HashSet<String> = HashSet::new();
        shared.notify_dirty();

        loop {
            if shared.shutdown.load(Ordering::Acquire) {
                break;
            }

            {
                let mut dirty = match shared.dirty.lock() {
                    Ok(g) => g,
                    Err(p) => p.into_inner(),
                };
                while !*dirty && !shared.shutdown.load(Ordering::Acquire) {
                    dirty = match shared.wakeup.wait(dirty) {
                        Ok(g) => g,
                        Err(p) => p.into_inner(),
                    };
                }
                if shared.shutdown.load(Ordering::Acquire) {
                    break;
                }
                *dirty = false;
            }

            let now_ms = current_timestamp_ms();
            let toasts = fetch_external_toasts(&listener);
            for item in toasts {
                if seen_ids.insert(item.id.clone()) {
                    let added = {
                        let mut hist = match shared.history.lock() {
                            Ok(g) => g,
                            Err(p) => p.into_inner(),
                        };
                        hist.push(item.clone(), now_ms)
                    };
                    if added {
                        let _ = app.emit(NOTIFICATION_RECEIVED_EVENT, &item);
                    }
                }
            }
        }

        if let Some(tok) = token {
            let _ = listener.RemoveNotificationChanged(tok);
        }
    }
}

pub fn start_notification_monitor(app: &AppHandle) {
    let state = app.state::<NotificationCenterState>();
    let mut slot = match state.worker.lock() {
        Ok(g) => g,
        Err(p) => p.into_inner(),
    };
    if slot.is_some() {
        return;
    }

    let shared = Arc::clone(&state.shared);
    let app_handle = app.clone();

    let handle = thread::Builder::new()
        .name("vortex-notification-monitor".to_string())
        .spawn(move || {
            #[cfg(windows)]
            win_notifications::run_listener_loop(app_handle, shared);

            #[cfg(not(windows))]
            {
                let _ = app_handle;
                shared.set_access(
                    NotificationAccessStatus::Unspecified,
                    Some("Non-Windows platform; running in local notification mode"),
                );
            }
        });

    if let Ok(join_handle) = handle {
        *slot = Some(join_handle);
    }
}

pub fn shutdown_notification_monitor(app: &AppHandle) {
    let state = app.state::<NotificationCenterState>();
    state.shared.shutdown.store(true, Ordering::Release);
    state.shared.wakeup.notify_all();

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

pub fn get_status(app: &AppHandle) -> Result<NotificationStatusSnapshot, String> {
    let state = app.state::<NotificationCenterState>();
    let now_ms = current_timestamp_ms();

    let (total_count, unread_count) = {
        let mut hist = state
            .shared
            .history
            .lock()
            .map_err(|_| "failed to lock notification history".to_string())?;
        hist.prune_expired(now_ms);
        (hist.len(), hist.unread_count())
    };

    let (mode, access_status, external_capture_active, reason) = state
        .shared
        .access_status
        .lock()
        .map_err(|_| "failed to lock notification status".to_string())?
        .clone();

    Ok(NotificationStatusSnapshot {
        mode,
        access_status,
        external_capture_active,
        reason,
        total_count,
        unread_count,
    })
}

pub fn get_notifications(app: &AppHandle) -> Result<Vec<NotificationItem>, String> {
    let state = app.state::<NotificationCenterState>();
    let now_ms = current_timestamp_ms();
    let mut hist = state
        .shared
        .history
        .lock()
        .map_err(|_| "failed to lock notification history".to_string())?;
    Ok(hist.list(now_ms))
}

pub fn push_notification(
    app: &AppHandle,
    item: NotificationItem,
) -> Result<NotificationItem, String> {
    let state = app.state::<NotificationCenterState>();
    let now_ms = current_timestamp_ms();
    {
        let mut hist = state
            .shared
            .history
            .lock()
            .map_err(|_| "failed to lock notification history".to_string())?;
        hist.push(item.clone(), now_ms);
    }
    let _ = app.emit(NOTIFICATION_RECEIVED_EVENT, &item);
    Ok(item)
}

pub fn dismiss_notification(app: &AppHandle, id: &str) -> Result<bool, String> {
    let state = app.state::<NotificationCenterState>();
    let mut hist = state
        .shared
        .history
        .lock()
        .map_err(|_| "failed to lock notification history".to_string())?;
    Ok(hist.dismiss(id))
}

pub fn clear_notifications(app: &AppHandle) -> Result<usize, String> {
    let state = app.state::<NotificationCenterState>();
    let mut hist = state
        .shared
        .history
        .lock()
        .map_err(|_| "failed to lock notification history".to_string())?;
    Ok(hist.clear())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_item(id: &str, created_at_ms: u64, expires_at_ms: Option<u64>) -> NotificationItem {
        NotificationItem {
            id: id.to_string(),
            app_name: "VORTEX".to_string(),
            title: format!("Title {id}"),
            body: format!("Body for {id}"),
            priority: NotificationPriority::Normal,
            source: NotificationSource::VortexInternal,
            created_at_ms,
            expires_at_ms,
            read: false,
        }
    }

    #[test]
    fn notification_item_serializes_expected_fields() {
        let item = NotificationItem {
            id: "n-1".to_string(),
            app_name: "System".to_string(),
            title: "Low Battery".to_string(),
            body: "18% remaining".to_string(),
            priority: NotificationPriority::High,
            source: NotificationSource::SystemTelemetry,
            created_at_ms: 1_700_000_000_000,
            expires_at_ms: Some(1_700_000_060_000),
            read: false,
        };

        let val = serde_json::to_value(&item).expect("should serialize");
        assert_eq!(val["priority"], "HIGH");
        assert_eq!(val["source"], "SYSTEM_TELEMETRY");
        assert_eq!(val["app_name"], "System");
        assert_eq!(val["title"], "Low Battery");
    }

    #[test]
    fn access_status_maps_to_external_or_local_fallback() {
        let (mode_ok, active_ok, _) =
            resolve_access_decision(NotificationAccessStatus::Allowed, None);
        assert_eq!(mode_ok, NotificationCaptureMode::ExternalActive);
        assert!(active_ok);

        let (mode_nopkg, active_nopkg, reason_nopkg) = resolve_access_decision(
            NotificationAccessStatus::UnsupportedNoPackageIdentity,
            None,
        );
        assert_eq!(mode_nopkg, NotificationCaptureMode::LocalFallback);
        assert!(!active_nopkg);
        assert!(reason_nopkg.contains("MSIX"));

        let (mode_denied, active_denied, _) =
            resolve_access_decision(NotificationAccessStatus::Denied, None);
        assert_eq!(mode_denied, NotificationCaptureMode::LocalFallback);
        assert!(!active_denied);
    }

    #[test]
    fn history_enforces_50_item_bound_prunes_expired_and_dismisses() {
        let mut hist = NotificationHistory::new(MAX_NOTIFICATION_HISTORY);
        let now = 10_000;

        for i in 0..60 {
            hist.push(make_item(&format!("n-{i}"), now + i, None), now + i);
        }
        assert_eq!(hist.len(), MAX_NOTIFICATION_HISTORY);
        let items = hist.list(now + 100);
        assert_eq!(items.first().unwrap().id, "n-59");
        assert_eq!(items.last().unwrap().id, "n-10");

        // Expired item is pruned on list()
        hist.push(make_item("expiring", now + 100, Some(now + 150)), now + 100);
        assert_eq!(hist.list(now + 120).first().unwrap().id, "expiring");
        assert_ne!(hist.list(now + 200).first().unwrap().id, "expiring");

        // Individual dismiss & clear
        assert!(hist.dismiss("n-59"));
        assert!(!hist.dismiss("nonexistent"));
        assert!(hist.clear() > 0);
        assert!(hist.is_empty());
    }

    #[cfg(windows)]
    #[test]
    fn unpackaged_windows_probe_returns_clean_status_without_panicking() {
        let (_listener, status, _detail) = win_notifications::probe_listener();
        // On an unpackaged test binary, Windows returns UnsupportedNoPackageIdentity or Denied/Unspecified,
        // or Allowed if run with package identity — in all cases it must not panic.
        assert!(matches!(
            status,
            NotificationAccessStatus::Allowed
                | NotificationAccessStatus::Denied
                | NotificationAccessStatus::Unspecified
                | NotificationAccessStatus::UnsupportedNoPackageIdentity
        ));
    }
}
