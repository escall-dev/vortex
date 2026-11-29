import { useEffect } from "react";
import { audioService } from "../services/native/audioService";
import { useAudioStore } from "../stores/useAudioStore";

/**
 * Hydrates live Windows WASAPI audio + display brightness on app startup and
 * listens for `audio://state-changed` Tauri events.
 */
export function useAudioSync(): void {
  useEffect(() => {
    void useAudioStore.getState().refreshAudio();
    void useAudioStore.getState().refreshBrightness();

    const unsubscribe = audioService.subscribeToAudioState((snapshot) => {
      useAudioStore.getState().applySnapshot(snapshot);
    });

    return () => {
      unsubscribe();
    };
  }, []);
}
