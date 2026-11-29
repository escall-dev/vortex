import { useEffect } from "react";
import { useUpdaterStore } from "../stores/useUpdaterStore";

export const STARTUP_UPDATE_CHECK_DELAY_MS = 5000;

/**
 * Loads the current app version on startup and schedules one silent background
 * update check 5 seconds after mount without blocking initial render.
 */
export function useUpdaterSync(): void {
  useEffect(() => {
    void useUpdaterStore.getState().loadCurrentVersion();

    const timer = window.setTimeout(() => {
      void useUpdaterStore.getState().checkForUpdates({ silent: true });
    }, STARTUP_UPDATE_CHECK_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, []);
}
