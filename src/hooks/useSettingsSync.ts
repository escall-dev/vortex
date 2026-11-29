import { useEffect } from "react";
import { interactionEngine } from "../features/island/engine/interactionEngine";
import { settingsService } from "../services/native/settingsService";
import { useSettingsStore } from "../stores/useSettingsStore";

/**
 * Hydrates persisted settings on startup, listens for `settings://updated`,
 * and handles the System Tray "Open Settings" event (`island://open-settings`).
 */
export function useSettingsSync(): void {
  useEffect(() => {
    void useSettingsStore.getState().hydrateSettings();

    const unsubscribeSettings = settingsService.subscribeToSettingsUpdates((settings) => {
      useSettingsStore.getState().applySettings(settings);
    });

    const unsubscribeOpenSettings = settingsService.subscribeToOpenSettings(() => {
      void (async () => {
        await interactionEngine.expandIsland("user_expand");
        await interactionEngine.setExpandedView("settings");
      })();
    });

    return () => {
      unsubscribeSettings();
      unsubscribeOpenSettings();
    };
  }, []);
}
