import { invoke } from "@tauri-apps/api/core";

export interface LiveMediaSession {
  title: string;
  artist: string;
  album: string;
  is_playing: boolean;
  position_sec: number;
  duration_sec: number;
  source_app: string;
  thumbnail_data_url: string | null;
}

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export const mediaService = {
  async getMediaSession(): Promise<LiveMediaSession | null> {
    if (!hasTauriRuntime()) return null;
    return invoke<LiveMediaSession | null>("get_media_session");
  },

  async playPause(): Promise<boolean> {
    if (!hasTauriRuntime()) return false;
    return invoke<boolean>("media_play_pause");
  },

  async next(): Promise<boolean> {
    if (!hasTauriRuntime()) return false;
    return invoke<boolean>("media_next");
  },

  async previous(): Promise<boolean> {
    if (!hasTauriRuntime()) return false;
    return invoke<boolean>("media_previous");
  },
};
