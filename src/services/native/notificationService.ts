import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { EventPriority } from "../../features/island/events/eventTypes";

export const NOTIFICATION_RECEIVED_EVENT = "notification://received";

export type NotificationPriority = EventPriority;
export type NotificationSource =
  | "WINDOWS_EXTERNAL"
  | "VORTEX_INTERNAL"
  | "SYSTEM_TELEMETRY"
  | "MEDIA";
export type NotificationCaptureMode = "EXTERNAL_ACTIVE" | "LOCAL_FALLBACK";
export type NotificationAccessStatus =
  | "ALLOWED"
  | "DENIED"
  | "UNSPECIFIED"
  | "UNSUPPORTED_NO_PACKAGE_IDENTITY";

export interface NotificationItem {
  id: string;
  app_name: string;
  title: string;
  body: string;
  priority: NotificationPriority;
  source: NotificationSource;
  created_at_ms: number;
  expires_at_ms: number | null;
  read: boolean;
}

export interface NotificationStatusSnapshot {
  mode: NotificationCaptureMode;
  access_status: NotificationAccessStatus;
  external_capture_active: boolean;
  reason: string;
  total_count: number;
  unread_count: number;
}

export interface PushNotificationInput {
  id?: string;
  app_name: string;
  title: string;
  body: string;
  priority: NotificationPriority;
  source?: NotificationSource;
  expires_at_ms?: number | null;
}

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function formatRelativeTime(createdAtMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));
  if (diffSec < 45) return "now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d`;
}

export const notificationService = {
  async getNotificationStatus(): Promise<NotificationStatusSnapshot | null> {
    if (!hasTauriRuntime()) return null;
    return invoke<NotificationStatusSnapshot>("get_notification_status");
  },

  async getNotifications(): Promise<NotificationItem[]> {
    if (!hasTauriRuntime()) return [];
    return invoke<NotificationItem[]>("get_notifications");
  },

  async dismissNotification(id: string): Promise<boolean> {
    if (!hasTauriRuntime()) return true;
    return invoke<boolean>("dismiss_notification", { id });
  },

  async clearNotifications(): Promise<number> {
    if (!hasTauriRuntime()) return 0;
    return invoke<number>("clear_notifications");
  },

  async pushNotification(input: PushNotificationInput): Promise<NotificationItem | null> {
    if (!hasTauriRuntime()) return null;
    return invoke<NotificationItem>("push_notification", {
      id: input.id ?? `vtx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      appName: input.app_name,
      title: input.title,
      body: input.body,
      priority: input.priority,
      source: input.source ?? "VORTEX_INTERNAL",
      expiresAtMs: input.expires_at_ms ?? null,
    });
  },

  subscribeToNotifications(handler: (item: NotificationItem) => void): () => void {
    if (!hasTauriRuntime()) {
      return () => {};
    }

    let disposed = false;
    let unlisten: UnlistenFn | null = null;

    void listen<NotificationItem>(NOTIFICATION_RECEIVED_EVENT, (event) => {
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
};
