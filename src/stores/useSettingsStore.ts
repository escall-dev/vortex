import { create } from "zustand";
import { interactionEngine } from "../features/island/engine/interactionEngine";
import {
  applyAccentColorCssVar,
  DEFAULT_USER_SETTINGS,
  settingsService,
  type UserSettings,
} from "../services/native/settingsService";

function applySettingsSideEffects(settings: UserSettings): void {
  applyAccentColorCssVar(settings.accentColor);

  const reducedMotionOverride =
    settings.reducedMotionOverride === "on"
      ? true
      : settings.reducedMotionOverride === "off"
        ? false
        : null;
  interactionEngine.setReducedMotionOverride(reducedMotionOverride);
  interactionEngine.setCompactAutoDismissMs(settings.autoDismissMs);
}

interface SettingsStoreState {
  settings: UserSettings;
  hydrated: boolean;
  isSaving: boolean;
  error: string | null;

  applySettings: (settings: UserSettings) => void;
  hydrateSettings: () => Promise<UserSettings>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<UserSettings | null>;
  toggleModule: (moduleId: string) => Promise<void>;
  resetSettings: () => Promise<UserSettings | null>;
  _reset: () => void;
}

export const useSettingsStore = create<SettingsStoreState>((set, get) => ({
  settings: {
    ...DEFAULT_USER_SETTINGS,
    enabledModules: [...DEFAULT_USER_SETTINGS.enabledModules],
  },
  hydrated: false,
  isSaving: false,
  error: null,

  applySettings: (settings) => {
    applySettingsSideEffects(settings);
    set({
      settings,
      hydrated: true,
      isSaving: false,
      error: null,
    });
  },

  hydrateSettings: async () => {
    try {
      const loaded = await settingsService.getSettings();
      if (loaded) {
        get().applySettings(loaded);
        return loaded;
      }
      applyAccentColorCssVar(get().settings.accentColor);
      set({ hydrated: true, error: null });
      return get().settings;
    } catch (err) {
      applyAccentColorCssVar(get().settings.accentColor);
      set({ hydrated: true, error: String(err) });
      return get().settings;
    }
  },

  updateSettings: async (patch) => {
    const prev = get().settings;
    const candidate: UserSettings = {
      ...prev,
      ...patch,
      enabledModules: patch.enabledModules
        ? [...patch.enabledModules]
        : [...prev.enabledModules],
    };

    applySettingsSideEffects(candidate);
    set({ settings: candidate, isSaving: true, error: null });

    try {
      const saved = await settingsService.updateSettings(candidate);
      const finalSettings = saved ?? candidate;
      applySettingsSideEffects(finalSettings);
      set({ settings: finalSettings, isSaving: false, error: null });
      return finalSettings;
    } catch (err) {
      // Roll back optimistic state on backend rejection (e.g. shortcut conflict)
      applySettingsSideEffects(prev);
      set({ settings: prev, isSaving: false, error: String(err) });
      return null;
    }
  },

  toggleModule: async (moduleId) => {
    const current = get().settings.enabledModules;
    const exists = current.includes(moduleId);
    if (exists && current.length <= 1) {
      // Keep at least one module enabled
      return;
    }
    const nextModules = exists
      ? current.filter((id) => id !== moduleId)
      : [...current, moduleId];
    await get().updateSettings({ enabledModules: nextModules });
  },

  resetSettings: async () => {
    set({ isSaving: true, error: null });
    try {
      const reset = await settingsService.resetSettings();
      const finalSettings = reset ?? {
        ...DEFAULT_USER_SETTINGS,
        enabledModules: [...DEFAULT_USER_SETTINGS.enabledModules],
      };
      applySettingsSideEffects(finalSettings);
      set({ settings: finalSettings, isSaving: false, error: null });
      return finalSettings;
    } catch (err) {
      set({ isSaving: false, error: String(err) });
      return null;
    }
  },

  _reset: () => {
    const defaults: UserSettings = {
      ...DEFAULT_USER_SETTINGS,
      enabledModules: [...DEFAULT_USER_SETTINGS.enabledModules],
    };
    applyAccentColorCssVar(defaults.accentColor);
    set({
      settings: defaults,
      hydrated: false,
      isSaving: false,
      error: null,
    });
  },
}));
