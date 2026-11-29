import { create } from "zustand";
import type { LiveMediaSession } from "../services/native/mediaService";
import { useMediaStore } from "./useMediaStore";

export type TimerUnit = "minutes" | "seconds";
export type ClipboardCategory = "All" | "Starred" | "Text" | "Links" | "Colors" | "Images";

export interface SimulatedTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  accentFrom: string;
  accentTo: string;
}

export interface SimulatedMixerApp {
  id: string;
  name: string;
  volume: number;
  muted: boolean;
}

export interface SimulatedClipboardItem {
  id: string;
  type: "Text" | "Links" | "Colors" | "Images";
  title: string;
  preview: string;
  meta: string;
  timestamp: string;
  hex?: string;
  starred: boolean;
}

export const SIMULATED_TRACKS: readonly SimulatedTrack[] = [
  {
    id: "trk-1",
    title: "Timeless",
    artist: "The Weeknd",
    album: "Hurry Up Tomorrow",
    durationSec: 256,
    accentFrom: "#d97706",
    accentTo: "#451a03",
  },
  {
    id: "trk-2",
    title: "Midnight Telemetry",
    artist: "VORTEX Synth Lab",
    album: "Horizon Zero",
    durationSec: 214,
    accentFrom: "#F58220",
    accentTo: "#27272a",
  },
  {
    id: "trk-3",
    title: "Obsidian Drift",
    artist: "Neon Meridian",
    album: "Glass Canopy",
    durationSec: 188,
    accentFrom: "#78350f",
    accentTo: "#18181b",
  },
];

export const AUDIO_OUTPUTS = [
  "Headphones",
  "Speakers (Realtek)",
  "HDMI Display",
] as const;

const INITIAL_MIXER_APPS: SimulatedMixerApp[] = [
  { id: "spotify", name: "Spotify", volume: 80, muted: false },
  { id: "chrome", name: "Chrome", volume: 55, muted: false },
  { id: "discord", name: "Discord", volume: 100, muted: false },
];

const INITIAL_CLIPBOARD_ITEMS: SimulatedClipboardItem[] = [
  {
    id: "clip-1",
    type: "Text",
    title: "Meeting note",
    preview: "Meeting moved to noon, same room.",
    meta: "6 words",
    timestamp: "Just now",
    starred: false,
  },
  {
    id: "clip-2",
    type: "Links",
    title: "github.com",
    preview: "/releases",
    meta: "github.com",
    timestamp: "6 min ago",
    starred: false,
  },
  {
    id: "clip-3",
    type: "Images",
    title: "2000 × 2000",
    preview: "2000 × 2000",
    meta: "PNG",
    timestamp: "12 min ago",
    starred: false,
  },
  {
    id: "clip-4",
    type: "Colors",
    title: "#FF9F43",
    preview: "#FF9F43",
    meta: "RGB(255, 159, 67)",
    timestamp: "2 min ago",
    hex: "#FF9F43",
    starred: true,
  },
  {
    id: "clip-5",
    type: "Colors",
    title: "#2F5BFF",
    preview: "#2F5BFF",
    meta: "RGB(47, 91, 255)",
    timestamp: "18 min ago",
    hex: "#2F5BFF",
    starred: false,
  },
  {
    id: "clip-6",
    type: "Colors",
    title: "#30D158",
    preview: "#30D158",
    meta: "RGB(48, 209, 88)",
    timestamp: "1 hr ago",
    hex: "#30D158",
    starred: false,
  },
];

interface WidgetsStoreState {
  timerUnit: TimerUnit;
  timerDurationSeconds: number;
  timerRemainingSeconds: number;
  timerRunning: boolean;
  setTimerUnit: (unit: TimerUnit) => void;
  setTimerSliderValue: (value: number) => void;
  toggleTimerRunning: () => void;
  resetTimer: () => void;
  tickTimer: () => void;

  stopwatchRunning: boolean;
  stopwatchElapsedMs: number;
  stopwatchStartedAt: number | null;
  stopwatchAccumulatedMs: number;
  toggleStopwatch: (now?: number) => void;
  pauseStopwatch: (now?: number) => void;
  resetStopwatch: () => void;
  syncStopwatch: (now?: number) => void;

  liveMedia: LiveMediaSession | null;
  liveMediaSyncedAt: number;
  setLiveMedia: (session: LiveMediaSession | null) => void;
  mediaTrackIndex: number;
  mediaPlaying: boolean;
  mediaProgressSec: number;
  toggleMediaPlaying: () => void;
  nextMediaTrack: () => void;
  prevMediaTrack: () => void;
  seekMedia: (sec: number) => void;

  masterVolume: number;
  masterMuted: boolean;
  audioOutput: string;
  setMasterVolume: (vol: number) => void;
  toggleMasterMuted: () => void;
  setAudioOutput: (device: string) => void;

  mixerApps: SimulatedMixerApp[];
  setAppVolume: (id: string, volume: number) => void;
  toggleAppMuted: (id: string) => void;

  clipboardCategory: ClipboardCategory;
  clipboardItems: SimulatedClipboardItem[];
  setClipboardCategory: (category: ClipboardCategory) => void;
  toggleStarClipboardItem: (id: string) => void;
  clearClipboard: () => void;

  _reset: () => void;
}

function defaultState() {
  return {
    timerUnit: "minutes" as TimerUnit,
    timerDurationSeconds: 15 * 60,
    timerRemainingSeconds: 15 * 60,
    timerRunning: false,

    stopwatchRunning: false,
    stopwatchElapsedMs: 0,
    stopwatchStartedAt: null as number | null,
    stopwatchAccumulatedMs: 0,

    liveMedia: null as LiveMediaSession | null,
    liveMediaSyncedAt: Date.now(),
    mediaTrackIndex: 0,
    mediaPlaying: true,
    mediaProgressSec: 85,

    masterVolume: 64,
    masterMuted: false,
    audioOutput: AUDIO_OUTPUTS[0] as string,

    mixerApps: INITIAL_MIXER_APPS.map((a) => ({ ...a })),

    clipboardCategory: "All" as ClipboardCategory,
    clipboardItems: INITIAL_CLIPBOARD_ITEMS.map((i) => ({ ...i })),
  };
}

export const useWidgetsStore = create<WidgetsStoreState>((set) => ({
  ...defaultState(),

  setTimerUnit: (unit) =>
    set((state) => {
      if (state.timerRunning) return { timerUnit: unit };
      const defaultSecs = unit === "minutes" ? 15 * 60 : 30;
      return {
        timerUnit: unit,
        timerDurationSeconds: defaultSecs,
        timerRemainingSeconds: defaultSecs,
      };
    }),

  setTimerSliderValue: (value) =>
    set((state) => {
      const maxVal = state.timerUnit === "minutes" ? 30 : 60;
      const clamped = Math.max(1, Math.min(maxVal, Math.round(value)));
      const seconds = state.timerUnit === "minutes" ? clamped * 60 : clamped;
      return {
        timerDurationSeconds: seconds,
        timerRemainingSeconds: seconds,
        timerRunning: false,
      };
    }),

  toggleTimerRunning: () =>
    set((state) => {
      if (state.timerRemainingSeconds <= 0) {
        return {
          timerRemainingSeconds: state.timerDurationSeconds,
          timerRunning: true,
        };
      }
      return { timerRunning: !state.timerRunning };
    }),

  resetTimer: () =>
    set((state) => ({
      timerRunning: false,
      timerRemainingSeconds: state.timerDurationSeconds,
    })),

  tickTimer: () =>
    set((state) => {
      if (!state.timerRunning) return state;
      if (state.timerRemainingSeconds <= 1) {
        return { timerRemainingSeconds: 0, timerRunning: false };
      }
      return { timerRemainingSeconds: state.timerRemainingSeconds - 1 };
    }),

  toggleStopwatch: (now = Date.now()) =>
    set((state) => {
      if (state.stopwatchRunning) {
        const delta =
          state.stopwatchStartedAt !== null ? Math.max(0, now - state.stopwatchStartedAt) : 0;
        const total = state.stopwatchAccumulatedMs + delta;
        return {
          stopwatchRunning: false,
          stopwatchStartedAt: null,
          stopwatchAccumulatedMs: total,
          stopwatchElapsedMs: total,
        };
      }
      return {
        stopwatchRunning: true,
        stopwatchStartedAt: now,
      };
    }),

  pauseStopwatch: (now = Date.now()) =>
    set((state) => {
      if (!state.stopwatchRunning) return state;
      const delta =
        state.stopwatchStartedAt !== null ? Math.max(0, now - state.stopwatchStartedAt) : 0;
      const total = state.stopwatchAccumulatedMs + delta;
      return {
        stopwatchRunning: false,
        stopwatchStartedAt: null,
        stopwatchAccumulatedMs: total,
        stopwatchElapsedMs: total,
      };
    }),

  resetStopwatch: () =>
    set({
      stopwatchRunning: false,
      stopwatchElapsedMs: 0,
      stopwatchStartedAt: null,
      stopwatchAccumulatedMs: 0,
    }),

  syncStopwatch: (now = Date.now()) =>
    set((state) => {
      if (!state.stopwatchRunning || state.stopwatchStartedAt === null) return state;
      const elapsed = state.stopwatchAccumulatedMs + Math.max(0, now - state.stopwatchStartedAt);
      return { stopwatchElapsedMs: elapsed };
    }),

  setLiveMedia: (liveMedia) => {
    useMediaStore.getState().applySnapshot(liveMedia);
    set((state) => {
      if (!liveMedia) {
        return { liveMedia: null, liveMediaSyncedAt: Date.now() };
      }
      const prev = state.liveMedia;
      const changedCheckpoint =
        !prev ||
        prev.title !== liveMedia.title ||
        prev.artist !== liveMedia.artist ||
        prev.is_playing !== liveMedia.is_playing ||
        prev.position_sec !== liveMedia.position_sec;

      return {
        liveMedia,
        liveMediaSyncedAt: changedCheckpoint ? Date.now() : state.liveMediaSyncedAt,
      };
    });
  },

  toggleMediaPlaying: () => set((state) => ({ mediaPlaying: !state.mediaPlaying })),

  nextMediaTrack: () =>
    set((state) => ({
      mediaTrackIndex: (state.mediaTrackIndex + 1) % SIMULATED_TRACKS.length,
      mediaProgressSec: 0,
    })),

  prevMediaTrack: () =>
    set((state) => ({
      mediaTrackIndex:
        (state.mediaTrackIndex - 1 + SIMULATED_TRACKS.length) % SIMULATED_TRACKS.length,
      mediaProgressSec: 0,
    })),

  seekMedia: (sec) =>
    set((state) => {
      const track = SIMULATED_TRACKS[state.mediaTrackIndex];
      return { mediaProgressSec: Math.max(0, Math.min(track.durationSec, Math.round(sec))) };
    }),

  setMasterVolume: (vol) =>
    set({
      masterVolume: Math.max(0, Math.min(100, Math.round(vol))),
      masterMuted: vol <= 0,
    }),

  toggleMasterMuted: () => set((state) => ({ masterMuted: !state.masterMuted })),

  setAudioOutput: (audioOutput) => set({ audioOutput }),

  setAppVolume: (id, volume) =>
    set((state) => ({
      mixerApps: state.mixerApps.map((app) =>
        app.id === id
          ? {
              ...app,
              volume: Math.max(0, Math.min(100, Math.round(volume))),
              muted: volume <= 0,
            }
          : app,
      ),
    })),

  toggleAppMuted: (id) =>
    set((state) => ({
      mixerApps: state.mixerApps.map((app) =>
        app.id === id ? { ...app, muted: !app.muted } : app,
      ),
    })),

  setClipboardCategory: (clipboardCategory) => set({ clipboardCategory }),

  toggleStarClipboardItem: (id) =>
    set((state) => ({
      clipboardItems: state.clipboardItems.map((item) =>
        item.id === id ? { ...item, starred: !item.starred } : item,
      ),
    })),

  clearClipboard: () => set({ clipboardItems: [] }),

  _reset: () => set(defaultState()),
}));
