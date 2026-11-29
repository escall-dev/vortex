import { create } from "zustand";
import { interactionEngine } from "../features/island/engine/interactionEngine";
import {
  mediaService,
  normalizeMediaSession,
  type LiveMediaSession,
  type MediaSessionSnapshot,
} from "../services/native/mediaService";
import { useIslandStore } from "./useIslandStore";

interface MediaStoreState {
  session: MediaSessionSnapshot | null;
  syncedAtMs: number;
  lastTrackKey: string | null;
  isLoading: boolean;
  error: string | null;

  applySnapshot: (
    snapshot: MediaSessionSnapshot | LiveMediaSession | null,
    nowMs?: number,
  ) => void;
  refreshSnapshot: () => Promise<MediaSessionSnapshot | null>;
  playPause: () => Promise<boolean>;
  nextTrack: () => Promise<boolean>;
  previousTrack: () => Promise<boolean>;
  seek: (positionSec: number) => Promise<boolean>;
  _reset: () => void;
}

export const useMediaStore = create<MediaStoreState>((set, get) => ({
  session: null,
  syncedAtMs: Date.now(),
  lastTrackKey: null,
  isLoading: false,
  error: null,

  applySnapshot: (rawSnapshot, nowMs = Date.now()) => {
    const normalized = normalizeMediaSession(rawSnapshot);
    const prev = get().session;
    const prevTrackKey = get().lastTrackKey;

    if (!normalized) {
      set({
        session: null,
        syncedAtMs: nowMs,
        isLoading: false,
        error: null,
      });
      return;
    }

    const trackChanged =
      prevTrackKey !== null && prevTrackKey !== normalized.track_key;
    const checkpointChanged =
      !prev ||
      prev.track_key !== normalized.track_key ||
      prev.playback_status !== normalized.playback_status ||
      prev.position_sec !== normalized.position_sec ||
      prev.duration_sec !== normalized.duration_sec;

    set({
      session: normalized,
      syncedAtMs: checkpointChanged ? nowMs : get().syncedAtMs,
      lastTrackKey: normalized.track_key,
      isLoading: false,
      error: null,
    });

    // Dispatch NORMAL priority track-change event when island is in BUMP/HIDDEN and playback is active
    const island = useIslandStore.getState();
    const isHiddenOrBump =
      island.currentState === "HIDDEN" || island.dockMode === "BUMP";

    if (trackChanged && normalized.is_playing && isHiddenOrBump) {
      void interactionEngine.dispatchIslandEvent({
        priority: "NORMAL",
        category: "activity",
        dedupeKey: `media-track-${normalized.track_key}`,
        title: normalized.title,
        subtitle: normalized.artist || normalized.album || normalized.source_app,
        wakeIfHidden: false,
      });
    }
  },

  refreshSnapshot: async () => {
    set({ isLoading: true, error: null });
    try {
      const snap = await mediaService.getMediaSnapshot();
      get().applySnapshot(snap);
      return snap;
    } catch (err) {
      set({ isLoading: false, error: String(err) });
      return null;
    }
  },

  playPause: async () => {
    try {
      const ok = await mediaService.playPause();
      const updated = await mediaService.getMediaSnapshot();
      if (updated) {
        get().applySnapshot(updated);
      }
      return ok;
    } catch (err) {
      set({ error: String(err) });
      return false;
    }
  },

  nextTrack: async () => {
    try {
      const ok = await mediaService.nextTrack();
      const updated = await mediaService.getMediaSnapshot();
      if (updated) {
        get().applySnapshot(updated);
      }
      return ok;
    } catch (err) {
      set({ error: String(err) });
      return false;
    }
  },

  previousTrack: async () => {
    try {
      const ok = await mediaService.previousTrack();
      const updated = await mediaService.getMediaSnapshot();
      if (updated) {
        get().applySnapshot(updated);
      }
      return ok;
    } catch (err) {
      set({ error: String(err) });
      return false;
    }
  },

  seek: async (positionSec) => {
    const current = get().session;
    const clamped =
      current && current.duration_sec > 0
        ? Math.max(0, Math.min(current.duration_sec, Math.round(positionSec)))
        : Math.max(0, Math.round(positionSec));

    if (current) {
      // Optimistically update local position so scrubbing feels instantaneous
      set({
        session: { ...current, position_sec: clamped },
        syncedAtMs: Date.now(),
      });
    }

    try {
      const ok = await mediaService.seek(clamped);
      return ok;
    } catch (err) {
      set({ error: String(err) });
      return false;
    }
  },

  _reset: () =>
    set({
      session: null,
      syncedAtMs: Date.now(),
      lastTrackKey: null,
      isLoading: false,
      error: null,
    }),
}));
