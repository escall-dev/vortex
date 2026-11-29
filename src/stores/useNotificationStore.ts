import { create } from "zustand";
import { interactionEngine } from "../features/island/engine/interactionEngine";
import {
  notificationService,
  type NotificationItem,
  type NotificationPriority,
  type NotificationSource,
  type NotificationStatusSnapshot,
} from "../services/native/notificationService";

export const MAX_NOTIFICATION_HISTORY = 50;

const DEFAULT_STATUS: NotificationStatusSnapshot = {
  mode: "LOCAL_FALLBACK",
  access_status: "UNSUPPORTED_NO_PACKAGE_IDENTITY",
  external_capture_active: false,
  reason: "Running in local VORTEX notification mode",
  total_count: 0,
  unread_count: 0,
};

export interface ReceiveNotificationInput {
  id?: string;
  app_name: string;
  title: string;
  body: string;
  priority: NotificationPriority;
  source?: NotificationSource;
  created_at_ms?: number;
  expires_at_ms?: number | null;
  read?: boolean;
  /** When false, stores in history without dispatching an island event (e.g. initial hydration). */
  dispatchToIsland?: boolean;
}

function pruneList(items: NotificationItem[], nowMs: number): NotificationItem[] {
  return items.filter(
    (item) => item.expires_at_ms === null || item.expires_at_ms > nowMs,
  );
}

function countUnread(items: NotificationItem[]): number {
  return items.reduce((acc, item) => acc + (item.read ? 0 : 1), 0);
}

let localSeq = 0;

interface NotificationStoreState {
  items: NotificationItem[];
  unreadCount: number;
  status: NotificationStatusSnapshot;
  isLoading: boolean;
  error: string | null;

  hydrateFromNative: () => Promise<void>;
  receiveNotification: (input: ReceiveNotificationInput, nowMs?: number) => NotificationItem | null;
  dismissNotification: (id: string) => Promise<void>;
  clearAll: () => Promise<void>;
  markAllRead: () => void;
  pruneExpired: (nowMs?: number) => number;
  setStatus: (status: NotificationStatusSnapshot) => void;
  _reset: () => void;
}

export const useNotificationStore = create<NotificationStoreState>((set, get) => ({
  items: [],
  unreadCount: 0,
  status: DEFAULT_STATUS,
  isLoading: false,
  error: null,

  hydrateFromNative: async () => {
    set({ isLoading: true, error: null });
    try {
      const [status, nativeItems] = await Promise.all([
        notificationService.getNotificationStatus(),
        notificationService.getNotifications(),
      ]);
      const nowMs = Date.now();
      const pruned = pruneList(nativeItems, nowMs).slice(0, MAX_NOTIFICATION_HISTORY);
      set((state) => ({
        items: pruned.length > 0 ? pruned : state.items,
        unreadCount: countUnread(pruned.length > 0 ? pruned : state.items),
        status: status ?? state.status,
        isLoading: false,
        error: null,
      }));
    } catch (err) {
      set({ isLoading: false, error: String(err) });
    }
  },

  receiveNotification: (input, nowMs = Date.now()) => {
    const expiresAt = input.expires_at_ms ?? null;
    if (expiresAt !== null && expiresAt <= nowMs) {
      get().pruneExpired(nowMs);
      return null;
    }

    localSeq += 1;
    const item: NotificationItem = {
      id: input.id ?? `notif-${nowMs}-${localSeq}`,
      app_name: input.app_name.trim() || "VORTEX",
      title: input.title,
      body: input.body,
      priority: input.priority,
      source: input.source ?? "VORTEX_INTERNAL",
      created_at_ms: input.created_at_ms ?? nowMs,
      expires_at_ms: expiresAt,
      read: input.read ?? false,
    };

    const existing = pruneList(get().items, nowMs).filter((n) => n.id !== item.id);
    const nextItems = [item, ...existing].slice(0, MAX_NOTIFICATION_HISTORY);
    const unreadCount = countUnread(nextItems);

    set((state) => ({
      items: nextItems,
      unreadCount,
      status: {
        ...state.status,
        total_count: nextItems.length,
        unread_count: unreadCount,
      },
      error: null,
    }));

    const shouldDispatch = input.dispatchToIsland ?? true;
    if (shouldDispatch) {
      const shouldWake = item.priority === "HIGH" || item.priority === "CRITICAL";
      void interactionEngine.dispatchIslandEvent(
        {
          priority: item.priority,
          category: shouldWake ? "alert" : "activity",
          dedupeKey: `notif-${item.id}`,
          title: item.title,
          subtitle: item.body || item.app_name,
          expiresAt: item.expires_at_ms ?? undefined,
          wakeIfHidden: shouldWake,
        },
        nowMs,
      );
    }

    return item;
  },

  dismissNotification: async (id) => {
    const nextItems = get().items.filter((item) => item.id !== id);
    const unreadCount = countUnread(nextItems);
    set((state) => ({
      items: nextItems,
      unreadCount,
      status: {
        ...state.status,
        total_count: nextItems.length,
        unread_count: unreadCount,
      },
    }));
    try {
      await notificationService.dismissNotification(id);
    } catch (err) {
      set({ error: String(err) });
    }
  },

  clearAll: async () => {
    set((state) => ({
      items: [],
      unreadCount: 0,
      status: {
        ...state.status,
        total_count: 0,
        unread_count: 0,
      },
    }));
    try {
      await notificationService.clearNotifications();
    } catch (err) {
      set({ error: String(err) });
    }
  },

  markAllRead: () => {
    const nextItems = get().items.map((item) => (item.read ? item : { ...item, read: true }));
    set((state) => ({
      items: nextItems,
      unreadCount: 0,
      status: {
        ...state.status,
        unread_count: 0,
      },
    }));
  },

  pruneExpired: (nowMs = Date.now()) => {
    const before = get().items;
    const nextItems = pruneList(before, nowMs);
    const removed = before.length - nextItems.length;
    if (removed > 0) {
      const unreadCount = countUnread(nextItems);
      set((state) => ({
        items: nextItems,
        unreadCount,
        status: {
          ...state.status,
          total_count: nextItems.length,
          unread_count: unreadCount,
        },
      }));
    }
    return removed;
  },

  setStatus: (status) => set({ status }),

  _reset: () =>
    set({
      items: [],
      unreadCount: 0,
      status: DEFAULT_STATUS,
      isLoading: false,
      error: null,
    }),
}));
