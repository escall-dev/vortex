import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export const MEDIA_STATE_CHANGED_EVENT = "media://state-changed";

export type PlaybackStatus = "PLAYING" | "PAUSED" | "STOPPED" | "UNKNOWN";

export interface MediaSessionSnapshot {
  title: string;
  artist: string;
  album: string;
  playback_status: PlaybackStatus;
  is_playing: boolean;
  position_sec: number;
  duration_sec: number;
  source_app: string;
  thumbnail_data_url: string | null;
  track_key: string;
  timestamp_ms: number;
}

/** Backwards-compatible alias for earlier Phase 02C imports. */
export type LiveMediaSession = Omit<
  MediaSessionSnapshot,
  "playback_status" | "track_key" | "timestamp_ms"
> & {
  playback_status?: PlaybackStatus;
  track_key?: string;
  timestamp_ms?: number;
};

export interface MediaStateChangedPayload {
  session: MediaSessionSnapshot | null;
  timestamp_ms: number;
}

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function normalizeMediaSession(
  raw: LiveMediaSession | MediaSessionSnapshot | null,
): MediaSessionSnapshot | null {
  if (!raw) return null;
  const playback_status: PlaybackStatus =
    raw.playback_status ?? (raw.is_playing ? "PLAYING" : "PAUSED");
  const is_playing = playback_status === "PLAYING";
  const duration_sec = Math.max(0, Math.floor(raw.duration_sec || 0));
  const rawPos = Math.max(0, Math.floor(raw.position_sec || 0));
  const position_sec = duration_sec > 0 ? Math.min(rawPos, duration_sec) : rawPos;
  const track_key =
    raw.track_key ??
    `${raw.source_app.trim()}|${raw.title.trim()}|${raw.artist.trim()}|${raw.album.trim()}`;

  return {
    title: raw.title,
    artist: raw.artist,
    album: raw.album,
    playback_status,
    is_playing,
    position_sec,
    duration_sec,
    source_app: raw.source_app,
    thumbnail_data_url: raw.thumbnail_data_url ?? null,
    track_key,
    timestamp_ms: raw.timestamp_ms ?? Date.now(),
  };
}

export const mediaService = {
  async getMediaSnapshot(): Promise<MediaSessionSnapshot | null> {
    if (!hasTauriRuntime()) return null;
    const raw = await invoke<MediaSessionSnapshot | null>("get_media_snapshot");
    return normalizeMediaSession(raw);
  },

  async getMediaSession(): Promise<MediaSessionSnapshot | null> {
    return this.getMediaSnapshot();
  },

  async playPause(): Promise<boolean> {
    if (!hasTauriRuntime()) return false;
    return invoke<boolean>("media_play_pause");
  },

  async nextTrack(): Promise<boolean> {
    if (!hasTauriRuntime()) return false;
    return invoke<boolean>("media_next_track");
  },

  async next(): Promise<boolean> {
    return this.nextTrack();
  },

  async previousTrack(): Promise<boolean> {
    if (!hasTauriRuntime()) return false;
    return invoke<boolean>("media_previous_track");
  },

  async previous(): Promise<boolean> {
    return this.previousTrack();
  },

  async seek(positionSec: number): Promise<boolean> {
    if (!hasTauriRuntime()) return false;
    const safePos = Math.max(0, Math.round(positionSec));
    return invoke<boolean>("media_seek", { positionSec: safePos });
  },

  subscribeToMediaState(handler: (payload: MediaStateChangedPayload) => void): () => void {
    if (!hasTauriRuntime()) {
      return () => {};
    }

    let disposed = false;
    let unlisten: UnlistenFn | null = null;

    void listen<MediaStateChangedPayload>(MEDIA_STATE_CHANGED_EVENT, (event) => {
      if (!disposed) {
        handler({
          session: normalizeMediaSession(event.payload.session),
          timestamp_ms: event.payload.timestamp_ms,
        });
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
