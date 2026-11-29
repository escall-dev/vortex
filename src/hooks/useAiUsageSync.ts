import { useEffect } from "react";
import { aiUsageService } from "../services/native/aiUsageService";
import { useAiUsageStore } from "../stores/useAiUsageStore";

/**
 * Hydrates live local Antigravity token usage on startup and listens for
 * `ai://usage-updated` events pushed by the Rust background monitor.
 */
export function useAiUsageSync(): void {
  useEffect(() => {
    void useAiUsageStore.getState().refreshUsage();

    const unsubscribe = aiUsageService.subscribeToAiUsage((snapshot) => {
      useAiUsageStore.getState().applySnapshot(snapshot);
    });

    return () => {
      unsubscribe();
    };
  }, []);
}
