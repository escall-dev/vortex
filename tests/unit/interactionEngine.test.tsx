import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import { windowService } from "../../src/services/native/windowService";
import { useEventStore } from "../../src/stores/useEventStore";
import { useIslandStore } from "../../src/stores/useIslandStore";

describe("Island Interaction Engine & UI Integration", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    interactionEngine.resetForTest("COMPACT");
  });

  afterEach(() => {
    interactionEngine.dispose();
  });

  it("expands on compact click, resizes native window to active view height, and collapses on Escape", async () => {
    const resizeSpy = vi.spyOn(windowService, "resizeIsland").mockResolvedValue({
      visible: true,
      always_on_top: true,
      width: 440,
      height: 190,
      top_offset: 12,
    });

    render(<App />);

    const expandTrigger = screen.getByRole("button", {
      name: "Expand VORTEX Dynamic Island",
    });
    fireEvent.click(expandTrigger);

    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("EXPANDED");
    });
    expect(resizeSpy).toHaveBeenCalledWith(440, 190);
    expect(screen.getByText("No Media Playing")).toBeInTheDocument();

    resizeSpy.mockResolvedValueOnce({
      visible: true,
      always_on_top: true,
      width: 248,
      height: 32,
      top_offset: 0,
    });

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("COMPACT");
      expect(resizeSpy).toHaveBeenCalledWith(248, 32);
    });
  });

  it("supports pin/unpin interaction and simulated event presentation/dismissal", async () => {
    render(<App />);

    // Expand (opens on default Media view)
    fireEvent.click(screen.getByRole("button", { name: "Expand VORTEX Dynamic Island" }));
    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("EXPANDED");
    });

    // Switch to Notifications view via vertical dot indicator
    fireEvent.click(screen.getByRole("tab", { name: "Switch to Notifications" }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Toggle simulated notification triggers" }),
      ).toBeInTheDocument();
    });

    // Open compact simulated test triggers and dispatch HIGH event
    fireEvent.click(
      screen.getByRole("button", { name: "Toggle simulated notification triggers" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "HIGH" }));
    await waitFor(() => {
      expect(screen.getByTestId("active-notification-preview")).toHaveTextContent(
        "Simulated Priority Update",
      );
    });

    // Pin from Expanded controls
    fireEvent.click(screen.getByRole("button", { name: "Pin island" }));
    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("PINNED");
    });

    // Unpin from CompactView pin badge
    fireEvent.click(screen.getByRole("button", { name: "Unpin island" }));
    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("COMPACT");
    });

    // Dismiss active event
    act(() => {
      interactionEngine.dismissCurrentEvent("user_hide");
    });
    expect(useEventStore.getState().activeEvent).toBeNull();
  });

  it("respects reduced-motion preference with immediate transitions", async () => {
    interactionEngine.resetForTest("HIDDEN");
    interactionEngine.setReducedMotionOverride(true);

    render(<App />);
    const bumpBtn = screen.getByRole("button", { name: "Restore VORTEX notch" });
    expect(bumpBtn).toHaveAttribute("data-reduced-motion", "true");
    expect(bumpBtn).toHaveAttribute("data-dock-mode", "BUMP");

    await act(async () => {
      await interactionEngine.showIsland("user_show", "COMPACT");
    });

    expect(useIslandStore.getState().currentState).toBe("COMPACT");

    await act(async () => {
      await interactionEngine.hideIsland("user_hide");
    });

    expect(useIslandStore.getState().currentState).toBe("HIDDEN");
  });

  it("synchronizes native visibility and rolls back on native show failure", async () => {
    interactionEngine.resetForTest("HIDDEN");
    interactionEngine.setReducedMotionOverride(true);

    interactionEngine.syncFromNativeVisibility(true, true);
    expect(useIslandStore.getState().currentState).toBe("COMPACT");
    expect(useIslandStore.getState().visible).toBe(true);

    interactionEngine.syncFromNativeVisibility(false, true);
    expect(useIslandStore.getState().currentState).toBe("HIDDEN");
    expect(useIslandStore.getState().visible).toBe(false);

    vi.spyOn(windowService, "showIsland").mockRejectedValueOnce(
      new Error("native show failed"),
    );
    const ok = await interactionEngine.showIsland("user_show", "COMPACT");
    expect(ok).toBe(false);
    expect(useIslandStore.getState().currentState).toBe("HIDDEN");
    expect(useIslandStore.getState().visible).toBe(false);
    expect(useIslandStore.getState().lastError).toContain("native show failed");
  });

  it("closes completely to tray from Expanded controls without showing BUMP pill, suppresses event wake, and reopens on manual toggle", async () => {
    interactionEngine.setReducedMotionOverride(true);
    const closeSpy = vi.spyOn(windowService, "closeIsland").mockResolvedValue();
    const hideSpy = vi.spyOn(windowService, "hideIsland").mockResolvedValue();
    const showSpy = vi.spyOn(windowService, "showIsland").mockResolvedValue();

    render(<App />);

    // Compact view should not show a close button
    expect(
      screen.queryByRole("button", { name: "Close island to tray" }),
    ).not.toBeInTheDocument();

    // Expand the island
    fireEvent.click(screen.getByRole("button", { name: "Expand VORTEX Dynamic Island" }));
    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("EXPANDED");
    });

    // Click manual Close button in Expanded header controls
    const closeBtn = screen.getByRole("button", { name: "Close island to tray" });
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("HIDDEN");
      expect(useIslandStore.getState().manuallyClosed).toBe(true);
      expect(useIslandStore.getState().visible).toBe(false);
    });

    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(hideSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Restore VORTEX notch" })).not.toBeInTheDocument();

    // Incoming CRITICAL event must NOT wake the manually closed island
    await act(async () => {
      await interactionEngine.dispatchIslandEvent({
        priority: "CRITICAL",
        dedupeKey: "manual-close-test",
        title: "Critical Alert",
        subtitle: "Should stay closed",
        category: "alert",
        wakeIfHidden: true,
      });
    });

    expect(useIslandStore.getState().currentState).toBe("HIDDEN");
    expect(useIslandStore.getState().manuallyClosed).toBe(true);
    expect(showSpy).not.toHaveBeenCalled();

    // Reopen manually via global shortcut toggle -> clears manuallyClosed and restores COMPACT
    await act(async () => {
      await interactionEngine.toggleIsland("global_shortcut");
    });

    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("COMPACT");
      expect(useIslandStore.getState().manuallyClosed).toBe(false);
      expect(useIslandStore.getState().visible).toBe(true);
    });
    expect(showSpy).toHaveBeenCalledTimes(1);
  });

  it("syncs tray Hide Island (manually_closed = true) without rendering BUMP pill", async () => {
    interactionEngine.setReducedMotionOverride(true);
    render(<App />);

    act(() => {
      interactionEngine.syncFromNativeVisibility(false, true, "NOTCH", true);
    });

    expect(useIslandStore.getState().currentState).toBe("HIDDEN");
    expect(useIslandStore.getState().manuallyClosed).toBe(true);
    expect(screen.queryByRole("button", { name: "Restore VORTEX notch" })).not.toBeInTheDocument();

    act(() => {
      interactionEngine.syncFromNativeVisibility(true, true, "NOTCH", false);
    });

    expect(useIslandStore.getState().currentState).toBe("COMPACT");
    expect(useIslandStore.getState().manuallyClosed).toBe(false);
  });
});
