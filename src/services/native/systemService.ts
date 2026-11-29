import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export const TELEMETRY_UPDATED_EVENT = "system://telemetry-updated";
export const CONNECTIVITY_CHANGED_EVENT = "system://connectivity-changed";

export type PowerSource = "AC" | "BATTERY" | "UNKNOWN";
export type PollingMode = "ACTIVE" | "LOW_POWER" | "PAUSED";
export type ConnectivityChangeKind =
  | "WIFI_DISCONNECTED"
  | "WIFI_RECONNECTED"
  | "WIFI_SWITCHED"
  | "NETWORK_OFFLINE"
  | "NETWORK_ONLINE";

export interface SystemTelemetrySnapshot {
  cpu_usage_percent: number;
  ram_used_gb: number;
  ram_total_gb: number;
  ram_usage_percent: number;
  battery_percent: number | null;
  has_battery: boolean;
  is_charging: boolean;
  power_source: PowerSource;
  wifi_connected: boolean;
  wifi_ssid: string | null;
  primary_interface: string;
  upload_bytes_per_sec: number;
  download_bytes_per_sec: number;
  internet_reachable: boolean;
  polling_mode: PollingMode;
  polling_interval_ms: number;
  timestamp_ms: number;
}

export interface ConnectivityChangeEvent {
  kind: ConnectivityChangeKind;
  previous_ssid: string | null;
  current_ssid: string | null;
  primary_interface: string;
  internet_reachable: boolean;
  timestamp_ms: number;
}

export interface PollingConfig {
  active_interval_ms: number;
  idle_interval_ms: number;
  paused: boolean;
}

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function subscribeToSystemEvent<T>(
  eventName: string,
  handler: (payload: T) => void,
): () => void {
  if (!hasTauriRuntime()) {
    return () => {};
  }

  let disposed = false;
  let unlisten: UnlistenFn | null = null;

  void listen<T>(eventName, (event) => {
    if (!disposed) {
      handler(event.payload);
    }
  }).then((fn) => {
    if (disposed) {
      fn();
    } else {
      unlisten = fn;
    }
  });

  return () => {
    disposed = true;
    if (unlisten) {
      unlisten();
      unlisten = null;
    }
  };
}

export function formatNetworkSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) {
    return "0 B/s";
  }
  if (bytesPerSec < 1024) {
    return `${Math.round(bytesPerSec)} B/s`;
  }
  const kb = bytesPerSec / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB/s`;
  }
  const mb = kb / 1024;
  if (mb < 1024) {
    return `${mb.toFixed(1)} MB/s`;
  }
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB/s`;
}

export const systemService = {
  async getSystemSnapshot(): Promise<SystemTelemetrySnapshot | null> {
    if (!hasTauriRuntime()) return null;
    return invoke<SystemTelemetrySnapshot>("get_system_snapshot");
  },

  async setPollingConfig(config: Partial<PollingConfig>): Promise<PollingConfig | null> {
    if (!hasTauriRuntime()) return null;
    return invoke<PollingConfig>("set_telemetry_polling_config", {
      activeIntervalMs: config.active_interval_ms ?? null,
      idleIntervalMs: config.idle_interval_ms ?? null,
      paused: config.paused ?? null,
    });
  },

  subscribeToTelemetry(handler: (snapshot: SystemTelemetrySnapshot) => void): () => void {
    return subscribeToSystemEvent<SystemTelemetrySnapshot>(TELEMETRY_UPDATED_EVENT, handler);
  },

  subscribeToConnectivityChanges(
    handler: (event: ConnectivityChangeEvent) => void,
  ): () => void {
    return subscribeToSystemEvent<ConnectivityChangeEvent>(
      CONNECTIVITY_CHANGED_EVENT,
      handler,
    );
  },
};
