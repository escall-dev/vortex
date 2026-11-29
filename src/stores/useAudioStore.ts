import { create } from "zustand";
import {
  audioService,
  clampScalar,
  percentToScalar,
  scalarToPercent,
  type AudioDeviceInfo,
  type AudioSessionInfo,
  type AudioSnapshot,
} from "../services/native/audioService";
import {
  quickActionsService,
  type BrightnessSnapshot,
} from "../services/native/quickActionsService";

const DEFAULT_BRIGHTNESS: BrightnessSnapshot = {
  supported: false,
  level: null,
  reason: "Checking display brightness support...",
};

interface AudioStoreState {
  masterVolume: number; // 0..100
  masterMuted: boolean;
  outputDeviceName: string;
  outputDevices: AudioDeviceInfo[];
  micMuted: boolean;
  micAvailable: boolean;
  sessions: AudioSessionInfo[];
  brightness: BrightnessSnapshot;
  isLoading: boolean;
  error: string | null;

  applySnapshot: (snapshot: AudioSnapshot) => void;
  refreshAudio: () => Promise<AudioSnapshot | null>;
  setMasterVolume: (percent: number) => Promise<void>;
  toggleMasterMute: () => Promise<void>;
  setAppVolume: (pid: number, percent: number) => Promise<void>;
  toggleAppMute: (pid: number) => Promise<void>;
  toggleMicMute: () => Promise<void>;
  refreshBrightness: () => Promise<BrightnessSnapshot>;
  setBrightness: (level: number) => Promise<void>;
  openSettings: (uri: string) => Promise<boolean>;
  _reset: () => void;
}

function defaultAudioState() {
  return {
    masterVolume: 50,
    masterMuted: false,
    outputDeviceName: "Default Audio",
    outputDevices: [] as AudioDeviceInfo[],
    micMuted: false,
    micAvailable: false,
    sessions: [] as AudioSessionInfo[],
    brightness: DEFAULT_BRIGHTNESS,
    isLoading: false,
    error: null as string | null,
  };
}

export const useAudioStore = create<AudioStoreState>((set, get) => ({
  ...defaultAudioState(),

  applySnapshot: (snapshot) =>
    set({
      masterVolume: scalarToPercent(snapshot.master_volume),
      masterMuted: snapshot.master_muted,
      outputDeviceName: snapshot.output_device_name || "Default Audio",
      outputDevices: snapshot.output_devices,
      micMuted: snapshot.mic_muted,
      micAvailable: snapshot.mic_available,
      sessions: snapshot.sessions,
      isLoading: false,
      error: null,
    }),

  refreshAudio: async () => {
    set({ isLoading: true, error: null });
    try {
      const snap = await audioService.getAudioSnapshot();
      if (snap) {
        get().applySnapshot(snap);
      } else {
        set({ isLoading: false });
      }
      return snap;
    } catch (err) {
      set({ isLoading: false, error: String(err) });
      return null;
    }
  },

  setMasterVolume: async (percent) => {
    const clampedPct = Math.max(0, Math.min(100, Math.round(percent)));
    const scalar = percentToScalar(clampedPct);
    set({
      masterVolume: clampedPct,
      masterMuted: clampedPct <= 0 ? true : false,
      error: null,
    });
    try {
      await audioService.setMasterVolume(scalar);
    } catch (err) {
      set({ error: String(err) });
    }
  },

  toggleMasterMute: async () => {
    const nextMuted = !get().masterMuted;
    set({ masterMuted: nextMuted, error: null });
    try {
      await audioService.setMasterMute(nextMuted);
    } catch (err) {
      set({ error: String(err) });
    }
  },

  setAppVolume: async (pid, percent) => {
    const clampedPct = Math.max(0, Math.min(100, Math.round(percent)));
    const scalar = clampScalar(clampedPct / 100);
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.pid === pid
          ? { ...s, volume: scalar, muted: clampedPct <= 0 ? true : false }
          : s,
      ),
      error: null,
    }));
    try {
      await audioService.setAppVolume(pid, scalar);
    } catch (err) {
      set({ error: String(err) });
    }
  },

  toggleAppMute: async (pid) => {
    const target = get().sessions.find((s) => s.pid === pid);
    if (!target) return;
    const nextMuted = !target.muted;
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.pid === pid ? { ...s, muted: nextMuted } : s,
      ),
      error: null,
    }));
    try {
      await audioService.setAppMute(pid, nextMuted);
    } catch (err) {
      set({ error: String(err) });
    }
  },

  toggleMicMute: async () => {
    const nextMuted = !get().micMuted;
    set({ micMuted: nextMuted, error: null });
    try {
      await audioService.setMicMute(nextMuted);
    } catch (err) {
      set({ error: String(err) });
    }
  },

  refreshBrightness: async () => {
    try {
      const snap = await quickActionsService.getBrightnessSnapshot();
      set({ brightness: snap });
      return snap;
    } catch (err) {
      const fallback: BrightnessSnapshot = {
        supported: false,
        level: null,
        reason: String(err),
      };
      set({ brightness: fallback });
      return fallback;
    }
  },

  setBrightness: async (level) => {
    const clamped = Math.max(0, Math.min(100, Math.round(level)));
    set((state) => ({
      brightness: { ...state.brightness, level: clamped },
      error: null,
    }));
    try {
      const updated = await quickActionsService.setDisplayBrightness(clamped);
      set({ brightness: updated });
    } catch (err) {
      set({ error: String(err) });
    }
  },

  openSettings: async (uri) => {
    try {
      return await quickActionsService.openWindowsSettings(uri);
    } catch (err) {
      set({ error: String(err) });
      return false;
    }
  },

  _reset: () => set(defaultAudioState()),
}));
