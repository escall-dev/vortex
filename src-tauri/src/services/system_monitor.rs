use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

use crate::services::connectivity::{
    detect_connectivity_change, sample_connectivity, ConnectivityMetrics, ThroughputTracker,
};
use crate::services::system_metrics::{
    calculate_cpu_usage_percent, read_battery_metrics, read_cpu_times, read_ram_metrics,
    BatteryMetrics, CpuTimes, PowerSource, RamMetrics,
};

pub const TELEMETRY_UPDATED_EVENT: &str = "system://telemetry-updated";
pub const CONNECTIVITY_CHANGED_EVENT: &str = "system://connectivity-changed";

pub const DEFAULT_ACTIVE_INTERVAL_MS: u64 = 2_000;
pub const DEFAULT_IDLE_INTERVAL_MS: u64 = 10_000;
pub const MIN_POLL_INTERVAL_MS: u64 = 500;
pub const MAX_POLL_INTERVAL_MS: u64 = 60_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PollingMode {
    Active,
    LowPower,
    Paused,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct PollingConfig {
    pub active_interval_ms: u64,
    pub idle_interval_ms: u64,
    pub paused: bool,
}

impl Default for PollingConfig {
    fn default() -> Self {
        Self {
            active_interval_ms: DEFAULT_ACTIVE_INTERVAL_MS,
            idle_interval_ms: DEFAULT_IDLE_INTERVAL_MS,
            paused: false,
        }
    }
}

pub fn validate_polling_config(config: PollingConfig) -> Result<PollingConfig, String> {
    if !(MIN_POLL_INTERVAL_MS..=MAX_POLL_INTERVAL_MS).contains(&config.active_interval_ms) {
        return Err(format!(
            "active_interval_ms {} out of bounds [{MIN_POLL_INTERVAL_MS}, {MAX_POLL_INTERVAL_MS}]",
            config.active_interval_ms
        ));
    }
    if !(MIN_POLL_INTERVAL_MS..=MAX_POLL_INTERVAL_MS).contains(&config.idle_interval_ms) {
        return Err(format!(
            "idle_interval_ms {} out of bounds [{MIN_POLL_INTERVAL_MS}, {MAX_POLL_INTERVAL_MS}]",
            config.idle_interval_ms
        ));
    }
    Ok(config)
}

pub fn resolve_polling_mode(island_visible: bool, config: PollingConfig) -> (PollingMode, u64) {
    if config.paused {
        (PollingMode::Paused, config.idle_interval_ms)
    } else if island_visible {
        (PollingMode::Active, config.active_interval_ms)
    } else {
        (PollingMode::LowPower, config.idle_interval_ms)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SystemTelemetrySnapshot {
    pub cpu_usage_percent: f32,
    pub ram_used_gb: f32,
    pub ram_total_gb: f32,
    pub ram_usage_percent: f32,
    pub battery_percent: Option<u8>,
    pub has_battery: bool,
    pub is_charging: bool,
    pub power_source: PowerSource,
    pub wifi_connected: bool,
    pub wifi_ssid: Option<String>,
    pub primary_interface: String,
    pub upload_bytes_per_sec: u64,
    pub download_bytes_per_sec: u64,
    pub internet_reachable: bool,
    pub polling_mode: PollingMode,
    pub polling_interval_ms: u64,
    pub timestamp_ms: u64,
}

impl Default for SystemTelemetrySnapshot {
    fn default() -> Self {
        Self {
            cpu_usage_percent: 0.0,
            ram_used_gb: 0.0,
            ram_total_gb: 0.0,
            ram_usage_percent: 0.0,
            battery_percent: None,
            has_battery: false,
            is_charging: false,
            power_source: PowerSource::Unknown,
            wifi_connected: false,
            wifi_ssid: None,
            primary_interface: "None".to_string(),
            upload_bytes_per_sec: 0,
            download_bytes_per_sec: 0,
            internet_reachable: false,
            polling_mode: PollingMode::Active,
            polling_interval_ms: DEFAULT_ACTIVE_INTERVAL_MS,
            timestamp_ms: 0,
        }
    }
}

struct MonitorInner {
    island_visible: bool,
    config: PollingConfig,
    last_cpu_times: Option<CpuTimes>,
    last_cpu_percent: f32,
    last_ram: RamMetrics,
    last_battery: BatteryMetrics,
    last_connectivity: Option<ConnectivityMetrics>,
    throughput_tracker: ThroughputTracker,
    latest_snapshot: SystemTelemetrySnapshot,
}

impl Default for MonitorInner {
    fn default() -> Self {
        Self {
            island_visible: true,
            config: PollingConfig::default(),
            last_cpu_times: read_cpu_times(),
            last_cpu_percent: 0.0,
            last_ram: RamMetrics::default(),
            last_battery: BatteryMetrics::default(),
            last_connectivity: None,
            throughput_tracker: ThroughputTracker::default(),
            latest_snapshot: SystemTelemetrySnapshot::default(),
        }
    }
}

struct MonitorShared {
    inner: Mutex<MonitorInner>,
    wakeup: Condvar,
    shutdown: AtomicBool,
}

pub struct SystemMonitorState {
    shared: Arc<MonitorShared>,
    worker: Mutex<Option<JoinHandle<()>>>,
}

impl Default for SystemMonitorState {
    fn default() -> Self {
        Self {
            shared: Arc::new(MonitorShared {
                inner: Mutex::new(MonitorInner::default()),
                wakeup: Condvar::new(),
                shutdown: AtomicBool::new(false),
            }),
            worker: Mutex::new(None),
        }
    }
}

fn current_timestamp_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn build_snapshot(
    cpu_usage_percent: f32,
    ram: RamMetrics,
    battery: BatteryMetrics,
    conn: &ConnectivityMetrics,
    polling_mode: PollingMode,
    polling_interval_ms: u64,
    timestamp_ms: u64,
) -> SystemTelemetrySnapshot {
    SystemTelemetrySnapshot {
        cpu_usage_percent,
        ram_used_gb: ram.used_gb,
        ram_total_gb: ram.total_gb,
        ram_usage_percent: ram.usage_percent,
        battery_percent: battery.percent,
        has_battery: battery.has_battery,
        is_charging: battery.is_charging,
        power_source: battery.power_source,
        wifi_connected: conn.wifi_connected,
        wifi_ssid: conn.ssid.clone(),
        primary_interface: conn.primary_interface.clone(),
        upload_bytes_per_sec: conn.upload_bytes_per_sec,
        download_bytes_per_sec: conn.download_bytes_per_sec,
        internet_reachable: conn.internet_reachable,
        polling_mode,
        polling_interval_ms,
        timestamp_ms,
    }
}

/// Samples telemetry inside the locked monitor state.
/// When `full_sample` is false (LowPower BUMP/HIDDEN mode), samples only lightweight battery and
/// connectivity/reachability while keeping idle CPU overhead minimal.
fn sample_once(
    shared: &MonitorShared,
    full_sample: bool,
) -> (
    SystemTelemetrySnapshot,
    Option<crate::services::connectivity::ConnectivityChangeEvent>,
) {
    let now_instant = Instant::now();
    let timestamp_ms = current_timestamp_ms();

    let cpu_sample = if full_sample { read_cpu_times() } else { None };
    let ram_sample = if full_sample {
        Some(read_ram_metrics())
    } else {
        None
    };
    let battery_sample = read_battery_metrics();

    let mut inner = match shared.inner.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };

    if full_sample {
        if let Some(curr_cpu) = cpu_sample {
            if let Some(prev_cpu) = inner.last_cpu_times {
                inner.last_cpu_percent = calculate_cpu_usage_percent(prev_cpu, curr_cpu);
            }
            inner.last_cpu_times = Some(curr_cpu);
        }
        if let Some(ram) = ram_sample {
            inner.last_ram = ram;
        }
    } else {
        // Reset CPU baseline so waking up from BUMP/HIDDEN gives a clean fresh delta
        inner.last_cpu_times = read_cpu_times();
    }

    inner.last_battery = battery_sample;

    let conn = sample_connectivity(&mut inner.throughput_tracker, full_sample, now_instant);
    let conn_change = inner
        .last_connectivity
        .as_ref()
        .and_then(|prev| detect_connectivity_change(prev, &conn, timestamp_ms));
    inner.last_connectivity = Some(conn.clone());

    let (polling_mode, polling_interval_ms) =
        resolve_polling_mode(inner.island_visible, inner.config);

    let snapshot = build_snapshot(
        inner.last_cpu_percent,
        inner.last_ram,
        inner.last_battery,
        &conn,
        polling_mode,
        polling_interval_ms,
        timestamp_ms,
    );
    inner.latest_snapshot = snapshot.clone();

    (snapshot, conn_change)
}

pub fn start_monitor(app: &AppHandle) {
    let state = app.state::<SystemMonitorState>();
    let mut worker_slot = match state.worker.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };
    if worker_slot.is_some() {
        return;
    }

    let shared = Arc::clone(&state.shared);
    let app_handle = app.clone();

    let handle = thread::Builder::new()
        .name("vortex-system-monitor".to_string())
        .spawn(move || {
            loop {
                if shared.shutdown.load(Ordering::Acquire) {
                    break;
                }

                let (mode, _interval_ms) = {
                    let inner = match shared.inner.lock() {
                        Ok(guard) => guard,
                        Err(poisoned) => poisoned.into_inner(),
                    };
                    resolve_polling_mode(inner.island_visible, inner.config)
                };

                if mode != PollingMode::Paused {
                    let full_sample = mode == PollingMode::Active;
                    let (snapshot, conn_change) = sample_once(&shared, full_sample);
                    let _ = app_handle.emit(TELEMETRY_UPDATED_EVENT, &snapshot);
                    if let Some(change) = conn_change {
                        let _ = app_handle.emit(CONNECTIVITY_CHANGED_EVENT, &change);
                    }
                }

                let inner = match shared.inner.lock() {
                    Ok(guard) => guard,
                    Err(poisoned) => poisoned.into_inner(),
                };
                if shared.shutdown.load(Ordering::Acquire) {
                    break;
                }

                let (wait_mode, wait_ms) =
                    resolve_polling_mode(inner.island_visible, inner.config);
                if wait_mode == PollingMode::Paused {
                    drop(shared.wakeup.wait(inner));
                } else {
                    drop(
                        shared
                            .wakeup
                            .wait_timeout(inner, Duration::from_millis(wait_ms)),
                    );
                }
            }
        });

    if let Ok(join_handle) = handle {
        *worker_slot = Some(join_handle);
    }
}

pub fn notify_visibility_change(app: &AppHandle, visible: bool) {
    let state = app.state::<SystemMonitorState>();
    let mut inner = match state.shared.inner.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };
    if inner.island_visible != visible {
        inner.island_visible = visible;
        state.shared.wakeup.notify_all();
    }
}

pub fn get_snapshot(app: &AppHandle) -> Result<SystemTelemetrySnapshot, String> {
    let state = app.state::<SystemMonitorState>();
    let (snapshot, conn_change) = sample_once(&state.shared, true);
    if let Some(change) = conn_change {
        let _ = app.emit(CONNECTIVITY_CHANGED_EVENT, &change);
    }
    Ok(snapshot)
}

pub fn update_polling_config(
    app: &AppHandle,
    active_interval_ms: Option<u64>,
    idle_interval_ms: Option<u64>,
    paused: Option<bool>,
) -> Result<PollingConfig, String> {
    let state = app.state::<SystemMonitorState>();
    let mut inner = state
        .shared
        .inner
        .lock()
        .map_err(|_| "failed to lock system monitor state".to_string())?;

    let candidate = PollingConfig {
        active_interval_ms: active_interval_ms.unwrap_or(inner.config.active_interval_ms),
        idle_interval_ms: idle_interval_ms.unwrap_or(inner.config.idle_interval_ms),
        paused: paused.unwrap_or(inner.config.paused),
    };

    let validated = validate_polling_config(candidate)?;
    inner.config = validated;
    state.shared.wakeup.notify_all();
    Ok(validated)
}

pub fn shutdown_monitor(app: &AppHandle) {
    let state = app.state::<SystemMonitorState>();
    state.shared.shutdown.store(true, Ordering::Release);
    state.shared.wakeup.notify_all();

    let maybe_handle = {
        let mut slot = match state.worker.lock() {
            Ok(guard) => guard,
            Err(poisoned) => poisoned.into_inner(),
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
    fn polling_config_validates_bounds() {
        assert!(validate_polling_config(PollingConfig::default()).is_ok());
        assert!(validate_polling_config(PollingConfig {
            active_interval_ms: 250,
            idle_interval_ms: 10_000,
            paused: false,
        })
        .is_err());
        assert!(validate_polling_config(PollingConfig {
            active_interval_ms: 2_000,
            idle_interval_ms: 120_000,
            paused: false,
        })
        .is_err());
    }

    #[test]
    fn adaptive_polling_mode_switches_between_active_low_power_and_paused() {
        let cfg = PollingConfig {
            active_interval_ms: 2_000,
            idle_interval_ms: 10_000,
            paused: false,
        };
        assert_eq!(resolve_polling_mode(true, cfg), (PollingMode::Active, 2_000));
        assert_eq!(
            resolve_polling_mode(false, cfg),
            (PollingMode::LowPower, 10_000)
        );

        let paused_cfg = PollingConfig {
            paused: true,
            ..cfg
        };
        assert_eq!(
            resolve_polling_mode(true, paused_cfg),
            (PollingMode::Paused, 10_000)
        );
    }
}
