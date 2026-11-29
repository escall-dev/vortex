import { create } from "zustand";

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
  accent: string;
}

export interface SimulatedClipboardItem {
  id: string;
  type: "Text" | "Links" | "Colors" | "Images";
  title: string;
  preview: string;
  meta: string;
  hex?: string;
  starred: boolean;
}

export const SIMULATED_TRACKS: readonly SimulatedTrack[] = [
  {
    id: "trk-1",
    title: "Midnight Telemetry",
    artist: "VORTEX Synth Lab",
    album: "Horizon Zero",
    durationSec: 214,
    accentFrom: "#3b82f6",
    accentTo: "#22d3ee",
  },
  {
    id: "trk-2",
    title: "Obsidian Drift",
    artist: "Neon Meridian",
    album: "Glass Canopy",
    durationSec: 188,
    accentFrom: "#6366f1",
    accentTo: "#06b6d4",
  },
  {
    id: "trk-3",
    title: "Orbital Pulse",
    artist: "Kinetix Collective",
    album: "Low Orbit",
    durationSec: 242,
    accentFrom: "#0ea5e9",
    accentTo: "#38bdf8",
  },
];

export const AUDIO_OUTPUTS = [
  "Speakers (Realtek Audio)",
  "Headphones (VORTEX BT)",
  "HDMI Display Output",
] as const;

const INITIAL_MIXER_APPS: SimulatedMixerApp[] = [
  { id: "spotify", name: "Spotify", volume: 78, muted: false, accent: "#22c55e" },
  { id: "chrome", name: "Chrome", volume: 54, muted: false, accent: "#3b82f6" },
  { id: "discord", name: "Discord", volume: 90, muted: false, accent: "#818cf8" },
];

const INITIAL_CLIPBOARD_ITEMS: SimulatedClipboardItem[] = [
  {
    id: "clip-1",
    type: "Text",
    title: "Release note snippet",
    preview: "VORTEX 0.2B multi-view island ready for verification.",
    meta: "54 chars · 2m ago",
    starred: true,
  },
  {
    id: "clip-2",
    type: "Links",
    title: "Tauri v2 Docs",
    preview: "https://v2.tauri.app/reference/javascript/api/",
    meta: "v2.tauri.app · 5m ago",
    starred: false,
  },
  {
    id: "clip-3",
    type: "Colors",
    title: "Electric Cyan",
    preview: "#22D3EE",
    meta: "RGB(34, 211, 238)",
    hex: "#22D3EE",
    starred: true,
  },
  {
    id: "clip-4",
    type: "Images",
    title: "island-mockup.png",
    preview: "1920 × 1080 px",
    meta: "PNG · 412 KB",
    starred: false,
  },
  {
    id: "clip-5",
    type: "Colors",
    title: "Graphite Surface",
    preview: "#0A0D14",
    meta: "RGB(10, 13, 20)",
    hex: "#0A0D14",
    starred: false,
  },
];

interface WidgetsStoreState {
  // Countdown Timer (working)
  timerUnit: TimerUnit;
  timerDurationSeconds: number;
  timerRemainingSeconds: number;
  timerRunning: boolean;
  setTimerUnit: (unit: TimerUnit) => void;
  setTimerSliderValue: (value: number) => void;
  toggleTimerRunning: () => void;
  resetTimer: () => void;
  tickTimer: () => void;

  // Stopwatch (working)
  stopwatchRunning: boolean;
  stopwatchElapsedMs: number;
  stopwatchStartedAt: number | null;
  stopwatchAccumulatedMs: number;
  toggleStopwatch: (now?: number) => void;
  pauseStopwatch: (now?: number) => void;
  resetStopwatch: () => void;
  syncStopwatch: (now?: number) => void;

  // Simulated Media
  mediaTrackIndex: number;
  mediaPlaying: boolean;
  mediaProgressSec: number;
  toggleMediaPlaying: () => void;
  nextMediaTrack: () => void;
  prevMediaTrack: () => void;
  seekMedia: (sec: number) => void;

  // Simulated Sound
  masterVolume: number;
  masterMuted: boolean;
  audioOutput: string;
  setMasterVolume: (vol: number) => void;
  toggleMasterMuted: () => void;
  setAudioOutput: (device: string) => void;

  // Simulated Mixer
  mixerApps: SimulatedMixerApp[];
  setAppVolume: (id: string, volume: number) => void;
  toggleAppMuted: (id: string) => void;

  // Simulated Clipboard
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
    timerDurationSeconds: 5 * 60,
    timerRemainingSeconds: 5 * 60,
    timerRunning: false,

    stopwatchRunning: false,
    stopwatchElapsedMs: 0,
    stopwatchStartedAt: null as number | null,
    stopwatchAccumulatedMs: 0,

    mediaTrackIndex: 0,
    mediaPlaying: true,
    mediaProgressSec: 74,

    masterVolume: 68,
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
      const defaultSecs = unit === "minutes" ? 5 * 60 : 30;
      return {
        timerUnit: unit,
        timerDurationSeconds: defaultSecs,
        timerRemainingSeconds: defaultSecs,
      };
    }),

  setTimerSliderValue: (value) =>
    set((state) => {
      const clamped = Math.max(1, Math.min(60, Math.round(value)));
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
        const delta = state.stopwatchStartedAt !== null ? Math.max(0, now - state.stopwatchStartedAt) : 0;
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
      const delta = state.stopwatchStartedAt !== null ? Math.max(0, now - state.stopwatchStartedAt) : 0;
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
