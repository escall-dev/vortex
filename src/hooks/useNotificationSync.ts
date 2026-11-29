import { useEffect } from "react";
import { notificationService } from "../services/native/notificationService";
import { useNotificationStore } from "../stores/useNotificationStore";

const EXPIRATION_PRUNE_INTERVAL_MS = 30_000;

/**
 * Hydrates notification status & history on startup, listens for native
 * `notification://received` Tauri events, and prunes expired items only while visible.
 */
export function useNotificationSync(visible: boolean): void {
  useEffect(() => {
    void useNotificationStore.getState().hydrateFromNative();

    const unsubscribe = notificationService.subscribeToNotifications((item) => {
      useNotificationStore.getState().receiveNotification(item);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    useNotificationStore.getState().pruneExpired();
    const pruneTimer = window.setInterval(() => {
      useNotificationStore.getState().pruneExpired();
    }, EXPIRATION_PRUNE_INTERVAL_MS);

    return () => {
      window.clearInterval(pruneTimer);
    };
  }, [visible]);
}
