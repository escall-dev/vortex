import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { IslandVisibilityEvent } from "../../types/island";

const VISIBILITY_CHANGED_EVENT = "island://visibility-changed";
const SHORTCUT_TRIGGERED_EVENT = "island://shortcut-triggered";

export interface ShortcutTriggeredEvent {
  shortcut: string;
}

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function subscribeToEvent<T>(
  eventName: string,
  handler: (payload: T) => void,
): () => void {
  if (!hasTauriRuntime()) {
    return () => {};
  }

  let disposed = false;
  let unlisten: UnlistenFn | null = null;

  void listen<T>(eventName, (event) => {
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
}

export function subscribeToVisibilityChanges(
  handler: (payload: IslandVisibilityEvent) => void,
): () => void {
  return subscribeToEvent<IslandVisibilityEvent>(VISIBILITY_CHANGED_EVENT, handler);
}

export function subscribeToGlobalShortcut(
  handler: (payload: ShortcutTriggeredEvent) => void,
): () => void {
  return subscribeToEvent<ShortcutTriggeredEvent>(SHORTCUT_TRIGGERED_EVENT, handler);
}
