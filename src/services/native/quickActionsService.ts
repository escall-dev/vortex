import { invoke } from "@tauri-apps/api/core";

export interface BrightnessSnapshot {
  supported: boolean;
  level: number | null;
  reason: string | null;
}

export type SettingsShortcutId = "sound" | "display" | "network" | "bluetooth" | "system";

export interface SettingsShortcutDefinition {
  id: SettingsShortcutId;
  label: string;
  uri: string;
}

export const SETTINGS_SHORTCUTS: readonly SettingsShortcutDefinition[] = [
  { id: "sound", label: "Sound", uri: "ms-settings:sound" },
  { id: "display", label: "Display", uri: "ms-settings:display" },
  { id: "network", label: "Network", uri: "ms-settings:network" },
  { id: "bluetooth", label: "Bluetooth", uri: "ms-settings:bluetooth" },
  { id: "system", label: "System", uri: "ms-settings:about" },
];

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export const quickActionsService = {
  async getBrightnessSnapshot(): Promise<BrightnessSnapshot> {
    if (!hasTauriRuntime()) {
      return {
        supported: false,
        level: null,
        reason: "Display brightness unavailable outside Windows runtime",
      };
    }
    return invoke<BrightnessSnapshot>("get_brightness_snapshot");
  },

  async setDisplayBrightness(level: number): Promise<BrightnessSnapshot> {
    const clamped = Math.max(0, Math.min(100, Math.round(level)));
    if (!hasTauriRuntime()) {
      return {
        supported: false,
        level: null,
        reason: "Display brightness unavailable outside Windows runtime",
      };
    }
    return invoke<BrightnessSnapshot>("set_display_brightness", { level: clamped });
  },

  async openWindowsSettings(uri: string): Promise<boolean> {
    if (!hasTauriRuntime()) return false;
    return invoke<boolean>("open_windows_settings", { uri });
  },
};
