import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type DownloadEvent, type Update } from "@tauri-apps/plugin-updater";

export interface UpdateDownloadProgress {
  downloadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
  phase: "downloading" | "installing";
}

export interface UpdateCheckResult {
  available: boolean;
  version?: string;
  body?: string;
  date?: string;
  rawUpdate?: Update;
}

export const FALLBACK_APP_VERSION = "1.0.0";

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/**
 * Classifies updater network/release errors into clean user-facing messages
 * so offline states and unpublished GitHub releases never look like crashes.
 */
export function formatUpdaterError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  const lower = raw.toLowerCase();

  if (
    lower.includes("404") ||
    lower.includes("not found") ||
    lower.includes("could not fetch a valid release json") ||
    lower.includes("release json")
  ) {
    return "No published release found yet";
  }

  if (
    lower.includes("network") ||
    lower.includes("offline") ||
    lower.includes("dns") ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("connection") ||
    lower.includes("failed to send request") ||
    lower.includes("error sending request")
  ) {
    return "Offline — unable to reach GitHub Releases";
  }

  if (lower.includes("signature") || lower.includes("pubkey")) {
    return "Update signature verification failed";
  }

  return raw.trim() || "Unable to check for updates";
}

export const updaterService = {
  async getCurrentVersion(): Promise<string> {
    if (!hasTauriRuntime()) return FALLBACK_APP_VERSION;
    try {
      return await getVersion();
    } catch {
      return FALLBACK_APP_VERSION;
    }
  },

  async checkForUpdate(): Promise<UpdateCheckResult> {
    if (!hasTauriRuntime()) {
      return { available: false };
    }

    const update = await check();
    if (!update) {
      return { available: false };
    }

    return {
      available: true,
      version: update.version,
      body: update.body ?? undefined,
      date: update.date ?? undefined,
      rawUpdate: update,
    };
  },

  async downloadAndInstallUpdate(
    update: Update,
    onProgress?: (progress: UpdateDownloadProgress) => void,
  ): Promise<void> {
    let totalBytes: number | null = null;
    let downloadedBytes = 0;

    await update.downloadAndInstall((event: DownloadEvent) => {
      switch (event.event) {
        case "Started": {
          totalBytes =
            typeof event.data.contentLength === "number" && event.data.contentLength > 0
              ? event.data.contentLength
              : null;
          downloadedBytes = 0;
          onProgress?.({
            downloadedBytes: 0,
            totalBytes,
            percent: totalBytes ? 0 : null,
            phase: "downloading",
          });
          break;
        }
        case "Progress": {
          downloadedBytes += event.data.chunkLength;
          const percent = totalBytes
            ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
            : null;
          onProgress?.({
            downloadedBytes,
            totalBytes,
            percent,
            phase: "downloading",
          });
          break;
        }
        case "Finished": {
          onProgress?.({
            downloadedBytes,
            totalBytes,
            percent: 100,
            phase: "installing",
          });
          break;
        }
      }
    });

    await relaunch();
  },
};
