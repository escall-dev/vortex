import { useEffect } from "react";
import { systemService } from "../services/native/systemService";
import { useSystemStore } from "../stores/useSystemStore";

/**
 * Subscribes to native Rust system telemetry & connectivity events and fetches
 * an immediate snapshot on startup.
 */
export function useSystemSync(): void {
  useEffect(() => {
    void useSystemStore.getState().refreshSnapshot();

    const unsubscribeTelemetry = systemService.subscribeToTelemetry((snapshot) => {
      useSystemStore.getState().applySnapshot(snapshot);
    });

    const unsubscribeConnectivity = systemService.subscribeToConnectivityChanges((event) => {
      useSystemStore.getState().handleConnectivityChange(event);
    });

    return () => {
      unsubscribeTelemetry();
      unsubscribeConnectivity();
    };
  }, []);
}
