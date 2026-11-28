import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { IslandVisibilityEvent } from "../../types/island";

const VISIBILITY_CHANGED_EVENT = "island://visibility-changed";

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function subscribeToVisibilityChanges(
  handler: (payload: IslandVisibilityEvent) => void,
): () => void {
  if (!hasTauriRuntime()) {
    return () => {};
  }

  let disposed = false;
  let unlisten: UnlistenFn | null = null;

  void listen<IslandVisibilityEvent>(VISIBILITY_CHANGED_EVENT, (event) => {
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
