import { create } from "zustand";
import type { LiveMediaSession } from "../services/native/mediaService";
import { useMediaStore } from "./useMediaStore";

export type TimerUnit = "minutes" | "seconds";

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

  /** Backwards-compatible bridge forwarding to `useMediaStore`. */
  setLiveMedia: (session: LiveMediaSession | null) => void;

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
  },

  _reset: () => set(defaultState()),
}));
