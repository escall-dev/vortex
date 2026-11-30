import type { DownloadEvent, Update } from "@tauri-apps/plugin-updater";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import { SettingsView } from "../../src/features/island/views/SettingsView";
import {
  PERIODIC_UPDATE_CHECK_INTERVAL_MS,
  STARTUP_UPDATE_CHECK_DELAY_MS,
  useUpdaterSync,
} from "../../src/hooks/useUpdaterSync";
import {
  formatUpdaterError,
  updaterService,
  type UpdateDownloadProgress,
} from "../../src/services/native/updaterService";
import { useUpdaterStore } from "../../src/stores/useUpdaterStore";

const mockRelaunch = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

vi.mock("@tauri-apps/plugin-process", () => ({
  relaunch: () => mockRelaunch(),
}));

function UpdaterSyncHarness() {
  useUpdaterSync();
  return null;
}

describe("Phase 10 Automatic Updates — updaterService, 5s Startup Check & Settings UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockRelaunch.mockClear();
    interactionEngine.resetForTest("EXPANDED");
    interactionEngine.setReducedMotionOverride(true);
    useUpdaterStore.getState()._reset();
  });

  afterEach(() => {
    vi.useRealTimers();
    interactionEngine.dispose();
    useUpdaterStore.getState()._reset();
  });

  it("formats offline, missing-release, and signature errors cleanly", () => {
    expect(
      formatUpdaterError(new Error("Could not fetch a valid release JSON from the remote")),
    ).toBe("No published release found yet");
    expect(formatUpdaterError(new Error("HTTP 404 Not Found"))).toBe(
      "No published release found yet",
    );
    expect(formatUpdaterError(new Error("error sending request for url: dns error"))).toBe(
      "Offline — unable to reach GitHub Releases",
    );
    expect(formatUpdaterError(new Error("signature mismatch for pubkey"))).toBe(
      "Update signature verification failed",
    );
  });

  it("tracks download progress events and calls relaunch() after install", async () => {
    const progressEvents: UpdateDownloadProgress[] = [];
    const fakeUpdate = {
      version: "1.0.1",
      downloadAndInstall: vi.fn(async (cb?: (e: DownloadEvent) => void) => {
        cb?.({ event: "Started", data: { contentLength: 1000 } });
        cb?.({ event: "Progress", data: { chunkLength: 400 } });
        cb?.({ event: "Progress", data: { chunkLength: 600 } });
        cb?.({ event: "Finished" });
      }),
    } as unknown as Update;

    await updaterService.downloadAndInstallUpdate(fakeUpdate, (p) => {
      progressEvents.push(p);
    });

    expect(progressEvents).toEqual([
      { downloadedBytes: 0, totalBytes: 1000, percent: 0, phase: "downloading" },
      { downloadedBytes: 400, totalBytes: 1000, percent: 40, phase: "downloading" },
      { downloadedBytes: 1000, totalBytes: 1000, percent: 100, phase: "downloading" },
      { downloadedBytes: 1000, totalBytes: 1000, percent: 100, phase: "installing" },
    ]);
    expect(mockRelaunch).toHaveBeenCalledTimes(1);
  });

  it("runs one silent background update check 5 seconds after startup and swallows offline errors", async () => {
    vi.useFakeTimers();
    vi.spyOn(updaterService, "getCurrentVersion").mockResolvedValue("1.0.0");
    const checkSpy = vi
      .spyOn(updaterService, "checkForUpdate")
      .mockRejectedValue(new Error("network offline"));

    render(<UpdaterSyncHarness />);

    expect(checkSpy).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(STARTUP_UPDATE_CHECK_DELAY_MS - 1);
    });
    expect(checkSpy).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
    });

    expect(checkSpy).toHaveBeenCalledTimes(1);
    expect(useUpdaterStore.getState().status).toBe("idle");
    expect(useUpdaterStore.getState().error).toBeNull();

    // Periodic 30-minute background re-check triggers automatically
    await act(async () => {
      vi.advanceTimersByTime(PERIODIC_UPDATE_CHECK_INTERVAL_MS);
      await Promise.resolve();
    });
    expect(checkSpy).toHaveBeenCalledTimes(2);
  });

  it("renders SettingsView Updates controls, handles manual check/offline error, download progress, and Install & Restart", async () => {
    vi.spyOn(updaterService, "getCurrentVersion").mockResolvedValue("1.0.0");
    const checkSpy = vi
      .spyOn(updaterService, "checkForUpdate")
      .mockRejectedValueOnce(new Error("Could not fetch a valid release JSON"));

    render(<SettingsView />);

    expect(await screen.findByTestId("current-app-version")).toHaveTextContent("v1.0.0");

    // First manual check -> missing release error handled cleanly
    fireEvent.click(screen.getByRole("button", { name: "Check for Updates" }));
    expect(await screen.findByText("No published release found yet")).toBeInTheDocument();

    // Second manual check -> update v1.0.1 available
    const fakeUpdate = { version: "1.0.1" } as unknown as Update;
    checkSpy.mockResolvedValueOnce({
      available: true,
      version: "1.0.1",
      body: "Bug fixes",
      rawUpdate: fakeUpdate,
    });

    fireEvent.click(screen.getByRole("button", { name: "Check for Updates" }));
    expect(await screen.findByText("v1.0.1 available")).toBeInTheDocument();

    const installBtn = screen.getByRole("button", { name: "Update to Restart" });
    expect(installBtn).toBeInTheDocument();

    // Clicking Install and Restart reports progress and invokes downloadAndInstallUpdate
    let resolveInstall: () => void = () => {};
    const downloadSpy = vi
      .spyOn(updaterService, "downloadAndInstallUpdate")
      .mockImplementation(async (_update, onProgress) => {
        onProgress?.({
          downloadedBytes: 500,
          totalBytes: 1000,
          percent: 50,
          phase: "downloading",
        });
        await new Promise<void>((resolve) => {
          resolveInstall = resolve;
        });
      });

    fireEvent.click(installBtn);

    await waitFor(() => {
      expect(screen.getByRole("progressbar", { name: "Update download progress" })).toHaveAttribute(
        "aria-valuenow",
        "50",
      );
      expect(screen.getByText("Downloading… 50%")).toBeInTheDocument();
    });
    expect(downloadSpy).toHaveBeenCalledWith(fakeUpdate, expect.any(Function));

    await act(async () => {
      resolveInstall();
    });
  });

  it("shows a subtle non-intrusive update indicator on the Settings rail dot when an update is available", () => {
    act(() => {
      useUpdaterStore.setState({
        status: "available",
        availableVersion: "1.0.1",
      });
    });

    render(<App />);

    const settingsTab = screen.getByRole("tab", { name: "Switch to Settings" });
    expect(settingsTab).toHaveAttribute("data-update-available", "true");
    expect(settingsTab).toHaveAttribute("title", "Settings (Update available)");
  });
});
