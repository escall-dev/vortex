import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export const CLIPBOARD_UPDATED_EVENT = "clipboard://updated";

export type ClipboardItemKind = "Text" | "Links" | "Colors" | "Images";
export type ClipboardCategory = "All" | "Starred" | ClipboardItemKind;

export interface ClipboardEntry {
  id: string;
  kind: ClipboardItemKind;
  title: string;
  preview: string;
  content: string;
  meta: string;
  hex: string | null;
  width: number | null;
  height: number | null;
  thumbnail_data_url: string | null;
  starred: boolean;
  created_at_ms: number;
}

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function formatClipboardTime(createdAtMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export const clipboardService = {
  async getHistory(): Promise<ClipboardEntry[]> {
    if (!hasTauriRuntime()) return [];
    return invoke<ClipboardEntry[]>("get_clipboard_history");
  },

  async copyItem(id: string): Promise<boolean> {
    if (!hasTauriRuntime()) return true;
    return invoke<boolean>("copy_clipboard_item", { id });
  },

  async togglePin(id: string): Promise<ClipboardEntry[] | null> {
    if (!hasTauriRuntime()) return null;
    return invoke<ClipboardEntry[]>("toggle_pin_clipboard_item", { id });
  },

  async deleteItem(id: string): Promise<ClipboardEntry[] | null> {
    if (!hasTauriRuntime()) return null;
    return invoke<ClipboardEntry[]>("delete_clipboard_item", { id });
  },

  async clearHistory(): Promise<ClipboardEntry[] | null> {
    if (!hasTauriRuntime()) return null;
    return invoke<ClipboardEntry[]>("clear_clipboard_history");
  },

  subscribeToClipboardUpdates(handler: (items: ClipboardEntry[]) => void): () => void {
    if (!hasTauriRuntime()) {
      return () => {};
    }

    let disposed = false;
    let unlisten: UnlistenFn | null = null;

    void listen<ClipboardEntry[]>(CLIPBOARD_UPDATED_EVENT, (event) => {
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
