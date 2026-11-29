import { create } from "zustand";
import { interactionEngine } from "../features/island/engine/interactionEngine";
import {
  systemService,
  type ConnectivityChangeEvent,
  type PollingConfig,
  type SystemTelemetrySnapshot,
} from "../services/native/systemService";
import { useNotificationStore } from "./useNotificationStore";

export const LOW_BATTERY_THRESHOLD_PERCENT = 20;
export const LOW_BATTERY_REARM_PERCENT = 25;

const DEFAULT_POLLING_CONFIG: PollingConfig = {
  active_interval_ms: 2_000,
  idle_interval_ms: 10_000,
  paused: false,
};

interface SystemStoreState {
  snapshot: SystemTelemetrySnapshot | null;
  pollingConfig: PollingConfig;
  lastUpdatedAt: number | null;
  lastConnectivityEvent: ConnectivityChangeEvent | null;
  lowBatteryAlerted: boolean;
  isLoading: boolean;
  error: string | null;

  applySnapshot: (snapshot: SystemTelemetrySnapshot) => void;
  handleConnectivityChange: (event: ConnectivityChangeEvent) => void;
  refreshSnapshot: () => Promise<SystemTelemetrySnapshot | null>;
  updatePollingConfig: (config: Partial<PollingConfig>) => Promise<PollingConfig | null>;
  _reset: () => void;
}

export const useSystemStore = create<SystemStoreState>((set, get) => ({
  snapshot: null,
  pollingConfig: DEFAULT_POLLING_CONFIG,
  lastUpdatedAt: null,
  lastConnectivityEvent: null,
  lowBatteryAlerted: false,
  isLoading: false,
  error: null,

  applySnapshot: (snapshot) => {
    const prevAlerted = get().lowBatteryAlerted;
    const isLowBattery =
      snapshot.has_battery &&
      !snapshot.is_charging &&
      snapshot.power_source === "BATTERY" &&
      snapshot.battery_percent !== null &&
      snapshot.battery_percent <= LOW_BATTERY_THRESHOLD_PERCENT;

    const shouldRearm =
      !snapshot.has_battery ||
      snapshot.is_charging ||
      snapshot.power_source === "AC" ||
      (snapshot.battery_percent !== null &&
        snapshot.battery_percent > LOW_BATTERY_REARM_PERCENT);

    let nextAlerted = prevAlerted;
    let shouldDispatchLowBattery = false;

    if (isLowBattery && !prevAlerted) {
      nextAlerted = true;
      shouldDispatchLowBattery = true;
    } else if (shouldRearm) {
      nextAlerted = false;
    }

    set({
      snapshot,
      lastUpdatedAt: snapshot.timestamp_ms || Date.now(),
      lowBatteryAlerted: nextAlerted,
      isLoading: false,
      error: null,
    });

    if (shouldDispatchLowBattery && snapshot.battery_percent !== null) {
      const subtitle = `${snapshot.battery_percent}% remaining — connect power`;
      useNotificationStore.getState().receiveNotification({
        app_name: "System",
        title: "Low Battery",
        body: subtitle,
        priority: "HIGH",
        source: "SYSTEM_TELEMETRY",
        dispatchToIsland: false,
      });
      void interactionEngine.dispatchIslandEvent({
        priority: "HIGH",
        category: "alert",
        dedupeKey: "system-low-battery",
        title: "Low Battery",
        subtitle,
        wakeIfHidden: true,
      });
    }
  },

  handleConnectivityChange: (event) => {
    set({ lastConnectivityEvent: event });

    switch (event.kind) {
      case "WIFI_DISCONNECTED": {
        const subtitle = event.previous_ssid
          ? `Lost connection to ${event.previous_ssid}`
          : "Wireless network unavailable";
        useNotificationStore.getState().receiveNotification({
          app_name: "Network",
          title: "Wi-Fi Disconnected",
          body: subtitle,
          priority: "HIGH",
          source: "SYSTEM_TELEMETRY",
          dispatchToIsland: false,
        });
        void interactionEngine.dispatchIslandEvent({
          priority: "HIGH",
          category: "alert",
          dedupeKey: "system-network-disconnect",
          title: "Wi-Fi Disconnected",
          subtitle,
          wakeIfHidden: true,
        });
        break;
      }
      case "NETWORK_OFFLINE":
        useNotificationStore.getState().receiveNotification({
          app_name: "Network",
          title: "Network Disconnected",
          body: "Internet access unavailable",
          priority: "HIGH",
          source: "SYSTEM_TELEMETRY",
          dispatchToIsland: false,
        });
        void interactionEngine.dispatchIslandEvent({
          priority: "HIGH",
          category: "alert",
          dedupeKey: "system-network-disconnect",
          title: "Network Disconnected",
          subtitle: "Internet access unavailable",
          wakeIfHidden: true,
        });
        break;
      case "WIFI_RECONNECTED":
        void interactionEngine.dispatchIslandEvent({
          priority: "NORMAL",
          category: "system",
          dedupeKey: "system-network-status",
          title: "Wi-Fi Connected",
          subtitle: event.current_ssid ?? event.primary_interface,
          wakeIfHidden: false,
        });
        break;
      case "WIFI_SWITCHED":
        void interactionEngine.dispatchIslandEvent({
          priority: "NORMAL",
          category: "system",
          dedupeKey: "system-network-status",
          title: "Network Switched",
          subtitle: event.current_ssid ?? event.primary_interface,
          wakeIfHidden: false,
        });
        break;
      case "NETWORK_ONLINE":
        void interactionEngine.dispatchIslandEvent({
          priority: "NORMAL",
          category: "system",
          dedupeKey: "system-network-status",
          title: "Back Online",
          subtitle: event.current_ssid ?? event.primary_interface,
          wakeIfHidden: false,
        });
        break;
    }
  },

  refreshSnapshot: async () => {
    set({ isLoading: true, error: null });
    try {
      const snap = await systemService.getSystemSnapshot();
      if (snap) {
        get().applySnapshot(snap);
      } else {
        set({ isLoading: false });
      }
      return snap;
    } catch (err) {
      set({ isLoading: false, error: String(err) });
      return null;
    }
  },

  updatePollingConfig: async (config) => {
    try {
      const updated = await systemService.setPollingConfig(config);
      if (updated) {
        set({ pollingConfig: updated, error: null });
      }
      return updated;
    } catch (err) {
      set({ error: String(err) });
      return null;
    }
  },

  _reset: () =>
    set({
      snapshot: null,
      pollingConfig: DEFAULT_POLLING_CONFIG,
      lastUpdatedAt: null,
      lastConnectivityEvent: null,
      lowBatteryAlerted: false,
      isLoading: false,
      error: null,
    }),
}));
