import type { Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import {
  FALLBACK_APP_VERSION,
  formatUpdaterError,
  updaterService,
} from "../services/native/updaterService";

export type UpdateStatus =
  | "idle"
  | "checking"
  | "available"
  | "up-to-date"
  | "downloading"
  | "installing"
  | "error";

interface UpdaterStoreState {
  currentVersion: string;
  status: UpdateStatus;
  availableVersion: string | null;
  releaseNotes: string | null;
  progressPercent: number | null;
  downloadedBytes: number;
  totalBytes: number | null;
  error: string | null;
  pendingUpdate: Update | null;

  loadCurrentVersion: () => Promise<void>;
  checkForUpdates: (options?: { silent?: boolean }) => Promise<void>;
  installAndRestart: () => Promise<void>;
  _reset: () => void;
}

const INITIAL_STATE = {
  currentVersion: FALLBACK_APP_VERSION,
  status: "idle" as UpdateStatus,
  availableVersion: null as string | null,
  releaseNotes: null as string | null,
  progressPercent: null as number | null,
  downloadedBytes: 0,
  totalBytes: null as number | null,
  error: null as string | null,
  pendingUpdate: null as Update | null,
};

export const useUpdaterStore = create<UpdaterStoreState>((set, get) => ({
  ...INITIAL_STATE,

  loadCurrentVersion: async () => {
    const version = await updaterService.getCurrentVersion();
    set({ currentVersion: version });
  },

  checkForUpdates: async (options) => {
    const silent = options?.silent ?? false;
    const currentStatus = get().status;
    if (
      currentStatus === "checking" ||
      currentStatus === "downloading" ||
      currentStatus === "installing"
    ) {
      return;
    }

    if (!silent) {
      set({
        status: "checking",
        error: null,
        progressPercent: null,
        downloadedBytes: 0,
        totalBytes: null,
      });
    }

    try {
      const result = await updaterService.checkForUpdate();
      if (result.available && result.version) {
        set({
          status: "available",
          availableVersion: result.version,
          releaseNotes: result.body ?? null,
          pendingUpdate: result.rawUpdate ?? null,
          error: null,
        });
      } else {
        set({
          status: silent ? "idle" : "up-to-date",
          availableVersion: null,
          releaseNotes: null,
          pendingUpdate: null,
          error: null,
        });
      }
    } catch (err) {
      if (silent) {
        set({ status: "idle", error: null });
      } else {
        set({
          status: "error",
          error: formatUpdaterError(err),
        });
      }
    }
  },

  installAndRestart: async () => {
    const { pendingUpdate, status } = get();
    if (!pendingUpdate || status === "downloading" || status === "installing") {
      return;
    }

    set({
      status: "downloading",
      progressPercent: 0,
      downloadedBytes: 0,
      totalBytes: null,
      error: null,
    });

    try {
      await updaterService.downloadAndInstallUpdate(pendingUpdate, (progress) => {
        set({
          status: progress.phase,
          downloadedBytes: progress.downloadedBytes,
          totalBytes: progress.totalBytes,
          progressPercent: progress.percent,
        });
      });
    } catch (err) {
      set({
        status: "error",
        error: formatUpdaterError(err),
        progressPercent: null,
      });
    }
  },

  _reset: () => set({ ...INITIAL_STATE }),
}));
