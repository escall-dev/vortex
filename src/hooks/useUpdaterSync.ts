import { useEffect } from "react";
import { useUpdaterStore } from "../stores/useUpdaterStore";

export const STARTUP_UPDATE_CHECK_DELAY_MS = 5000;
export const PERIODIC_UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

/**
 * Loads the current app version on startup, runs a silent check 5 seconds after
 * mount, and re-checks silently every 30 minutes so newly pushed releases appear
 * in Settings for 1-click "Install and Restart" without interrupting active work.
 */
export function useUpdaterSync(): void {
  useEffect(() => {
    void useUpdaterStore.getState().loadCurrentVersion();

    const runSilentCheck = () => {
      const { status, checkForUpdates } = useUpdaterStore.getState();
      if (status === "available") {
        return;
      }
      void checkForUpdates({ silent: true });
    };

    const startupTimer = window.setTimeout(runSilentCheck, STARTUP_UPDATE_CHECK_DELAY_MS);
    const periodicTimer = window.setInterval(runSilentCheck, PERIODIC_UPDATE_CHECK_INTERVAL_MS);

    return () => {
      window.clearTimeout(startupTimer);
      window.clearInterval(periodicTimer);
    };
  }, []);
}
