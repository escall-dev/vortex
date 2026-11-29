import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export const AI_USAGE_UPDATED_EVENT = "ai://usage-updated";

export interface AntigravityUsageSnapshot {
  detected: boolean;
  log_root: string;
  active_model: string | null;
  tokens_today: number;
  input_tokens_today: number;
  output_tokens_today: number;
  cache_read_tokens_today: number;
  tokens_5h: number;
  tokens_7d: number;
  sessions_today: number;
  turns_today: number;
  five_hour_percent: number;
  weekly_percent: number;
  reset_estimate_ms: number | null;
  updated_at_ms: number;
}

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function formatTokenCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "0";
  if (count < 1_000) return String(Math.round(count));
  if (count < 1_000_000) {
    const k = count / 1_000;
    return `${k < 10 ? k.toFixed(1) : Math.round(k)}K`;
  }
  const m = count / 1_000_000;
  return `${m < 100 ? m.toFixed(1) : Math.round(m)}M`;
}

export function formatClockTime(timestampMs: number | null): string {
  if (!timestampMs || !Number.isFinite(timestampMs)) return "--";
  const d = new Date(timestampMs);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export const aiUsageService = {
  async getAiUsageSnapshot(): Promise<AntigravityUsageSnapshot | null> {
    if (!hasTauriRuntime()) return null;
    return invoke<AntigravityUsageSnapshot>("get_ai_usage_snapshot");
  },

  subscribeToAiUsage(handler: (snapshot: AntigravityUsageSnapshot) => void): () => void {
    if (!hasTauriRuntime()) {
      return () => {};
    }

    let disposed = false;
    let unlisten: UnlistenFn | null = null;

    void listen<AntigravityUsageSnapshot>(AI_USAGE_UPDATED_EVENT, (event) => {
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
