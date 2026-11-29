import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export const AUDIO_STATE_CHANGED_EVENT = "audio://state-changed";

export interface AudioDeviceInfo {
  id: string;
  name: string;
  is_default: boolean;
}

export interface AudioSessionInfo {
  id: string;
  pid: number;
  name: string;
  /** Scalar volume in `[0.0, 1.0]`. */
  volume: number;
  muted: boolean;
  is_active: boolean;
}

export interface AudioSnapshot {
  /** Scalar volume in `[0.0, 1.0]`. */
  master_volume: number;
  master_muted: boolean;
  output_device_name: string;
  output_devices: AudioDeviceInfo[];
  mic_muted: boolean;
  mic_available: boolean;
  sessions: AudioSessionInfo[];
  timestamp_ms: number;
}

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function clampScalar(volume: number): number {
  if (!Number.isFinite(volume)) return 0;
  return Math.max(0, Math.min(1, volume));
}

export function scalarToPercent(volume: number): number {
  return Math.round(clampScalar(volume) * 100);
}

export function percentToScalar(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return clampScalar(percent / 100);
}

export const audioService = {
  async getAudioSnapshot(): Promise<AudioSnapshot | null> {
    if (!hasTauriRuntime()) return null;
    return invoke<AudioSnapshot>("get_audio_snapshot");
  },

  async setMasterVolume(scalar: number): Promise<number> {
    const clamped = clampScalar(scalar);
    if (!hasTauriRuntime()) return clamped;
    return invoke<number>("set_master_volume", { volume: clamped });
  },

  async setMasterMute(muted: boolean): Promise<boolean> {
    if (!hasTauriRuntime()) return muted;
    return invoke<boolean>("set_master_mute", { muted });
  },

  async setMicMute(muted: boolean): Promise<boolean> {
    if (!hasTauriRuntime()) return muted;
    return invoke<boolean>("set_mic_mute", { muted });
  },

  async setAppVolume(pid: number, scalar: number): Promise<number> {
    const clamped = clampScalar(scalar);
    if (!hasTauriRuntime()) return clamped;
    return invoke<number>("set_app_volume", { pid, volume: clamped });
  },

  async setAppMute(pid: number, muted: boolean): Promise<boolean> {
    if (!hasTauriRuntime()) return muted;
    return invoke<boolean>("set_app_mute", { pid, muted });
  },

  subscribeToAudioState(handler: (snapshot: AudioSnapshot) => void): () => void {
    if (!hasTauriRuntime()) {
      return () => {};
    }

    let disposed = false;
    let unlisten: UnlistenFn | null = null;

    void listen<AudioSnapshot>(AUDIO_STATE_CHANGED_EVENT, (event) => {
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
