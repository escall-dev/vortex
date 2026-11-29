import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export const SETTINGS_UPDATED_EVENT = "settings://updated";
export const OPEN_SETTINGS_EVENT = "island://open-settings";

export type DefaultDockSetting = "NOTCH" | "FLOATING";
export type ReducedMotionSetting = "system" | "on" | "off";

export interface UserSettings {
  accentColor: string;
  defaultDockMode: DefaultDockSetting;
  reducedMotionOverride: ReducedMotionSetting;
  autoDismissMs: number | null;
  telemetryIntervalMs: number;
  enabledModules: string[];
  globalShortcut: string;
  launchAtStartup: boolean;
}

export interface AccentPreset {
  name: string;
  hex: string;
}

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  { name: "Warm Orange", hex: "#F58220" },
  { name: "Electric Cyan", hex: "#00D2FF" },
  { name: "Emerald", hex: "#30D158" },
  { name: "Violet", hex: "#A855F7" },
];

export const SHORTCUT_PRESETS: readonly string[] = [
  "Ctrl+Shift+V",
  "Ctrl+Shift+Space",
  "Ctrl+Alt+V",
  "Alt+Shift+V",
];

export const TELEMETRY_INTERVAL_PRESETS: readonly { label: string; ms: number }[] = [
  { label: "1s", ms: 1_000 },
  { label: "2s", ms: 2_000 },
  { label: "5s", ms: 5_000 },
  { label: "10s", ms: 10_000 },
];

export const AUTO_DISMISS_PRESETS: readonly { label: string; ms: number | null }[] = [
  { label: "Off", ms: null },
  { label: "5s", ms: 5_000 },
  { label: "10s", ms: 10_000 },
  { label: "15s", ms: 15_000 },
];

export const DEFAULT_USER_SETTINGS: UserSettings = {
  accentColor: "#F58220",
  defaultDockMode: "NOTCH",
  reducedMotionOverride: "system",
  autoDismissMs: null,
  telemetryIntervalMs: 2_000,
  enabledModules: [
    "media",
    "system",
    "notifications",
    "sound",
    "timer",
    "stopwatch",
    "ai-usage",
    "calendar",
    "clipboard",
  ],
  globalShortcut: "Ctrl+Shift+V",
  launchAtStartup: false,
};

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function applyAccentColorCssVar(accentColor: string): void {
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.style.setProperty("--vortex-accent", accentColor);
  }
}

export const settingsService = {
  async getSettings(): Promise<UserSettings | null> {
    if (!hasTauriRuntime()) return null;
    return invoke<UserSettings>("get_settings");
  },

  async updateSettings(settings: UserSettings): Promise<UserSettings | null> {
    if (!hasTauriRuntime()) return settings;
    return invoke<UserSettings>("update_settings", { settings });
  },

  async resetSettings(): Promise<UserSettings | null> {
    if (!hasTauriRuntime()) return { ...DEFAULT_USER_SETTINGS };
    return invoke<UserSettings>("reset_settings");
  },

  subscribeToSettingsUpdates(handler: (settings: UserSettings) => void): () => void {
    if (!hasTauriRuntime()) {
      return () => {};
    }

    let disposed = false;
    let unlisten: UnlistenFn | null = null;

    void listen<UserSettings>(SETTINGS_UPDATED_EVENT, (event) => {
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
  },

  subscribeToOpenSettings(handler: () => void): () => void {
    if (!hasTauriRuntime()) {
      return () => {};
    }

    let disposed = false;
    let unlisten: UnlistenFn | null = null;

    void listen(OPEN_SETTINGS_EVENT, () => {
      if (!disposed) {
        handler();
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
  },
};
