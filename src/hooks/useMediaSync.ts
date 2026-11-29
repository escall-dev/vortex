import { useEffect } from "react";
import { mediaService } from "../services/native/mediaService";
import { useMediaStore } from "../stores/useMediaStore";

/**
 * Syncs live Windows GSMTC media state at app startup via an initial snapshot
 * and event-driven `media://state-changed` Tauri events (no heavy polling).
 */
export function useMediaSync(_active?: boolean): void {
  useEffect(() => {
    void useMediaStore.getState().refreshSnapshot();

    const unsubscribe = mediaService.subscribeToMediaState((payload) => {
      useMediaStore.getState().applySnapshot(payload.session, payload.timestamp_ms || Date.now());
    });

    return () => {
      unsubscribe();
    };
  }, []);
}
