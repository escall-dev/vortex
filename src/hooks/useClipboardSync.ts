import { useEffect } from "react";
import { clipboardService } from "../services/native/clipboardService";
import { useClipboardStore } from "../stores/useClipboardStore";

/**
 * Hydrates persisted clipboard history on app startup and subscribes to live
 * `clipboard://updated` events emitted by the Win32 clipboard listener.
 */
export function useClipboardSync(): void {
  useEffect(() => {
    void useClipboardStore.getState().refreshHistory();

    const unsubscribe = clipboardService.subscribeToClipboardUpdates((items) => {
      useClipboardStore.getState().applyHistory(items);
    });

    return () => {
      unsubscribe();
    };
  }, []);
}
