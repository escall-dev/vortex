import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import { windowService } from "../../src/services/native/windowService";
import { useIslandStore } from "../../src/stores/useIslandStore";

describe("Phase 02C Docking Engine (NOTCH, FLOATING, BUMP)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    interactionEngine.resetForTest("COMPACT", "NOTCH");
    interactionEngine.setReducedMotionOverride(true);
  });

  afterEach(() => {
    interactionEngine.dispose();
  });

  it("renders slim 248x32 NOTCH mode with SVG ears, far-left artwork, and far-right live visualizer", () => {
    render(<App />);

    const island = screen.getByLabelText("VORTEX Dynamic Island");
    expect(island).toHaveAttribute("data-dock-mode", "NOTCH");
    expect(island).toHaveAttribute("data-island-height", "32");
    expect(screen.getByTestId("notch-ear-left")).toBeInTheDocument();
    expect(screen.getByTestId("notch-ear-right")).toBeInTheDocument();
    expect(screen.getByLabelText("Album artwork thumbnail")).toBeInTheDocument();
    expect(screen.getByLabelText("Live audio visualizer").children).toHaveLength(4);
    expect(screen.queryByText("VORTEX")).not.toBeInTheDocument();
  });

  it("detaches NOTCH to FLOATING when dragged down past 28px and snaps back to NOTCH within 18px of top", async () => {
    const moveSpy = vi.spyOn(windowService, "moveIsland").mockResolvedValue({
      visible: true,
      always_on_top: true,
      dock_mode: "FLOATING",
      width: 380,
      height: 64,
      top_offset: 0,
      x: 780,
      y: 45,
    });
    const dockSpy = vi.spyOn(windowService, "setDockMode").mockResolvedValue({
      visible: true,
      always_on_top: true,
      dock_mode: "NOTCH",
      width: 380,
      height: 64,
      top_offset: 0,
      x: null,
      y: null,
    });

    render(<App />);

    // Drag horizontally along top notch (deltaY <= 28px) stays in NOTCH and slides side-to-side
    await act(async () => {
      await interactionEngine.handleDragMove("NOTCH", 10, 620, 10);
    });
    expect(useIslandStore.getState().dockMode).toBe("NOTCH");
    expect(dockSpy).toHaveBeenCalledWith("NOTCH", 620);
    expect(moveSpy).not.toHaveBeenCalled();

    // Drag downward > 28px breaks free into FLOATING
    await act(async () => {
      await interactionEngine.handleDragMove("NOTCH", 35, 780, 45);
    });
    expect(useIslandStore.getState().dockMode).toBe("FLOATING");
    expect(moveSpy).toHaveBeenCalledWith(780, 45);
    expect(screen.queryByTestId("notch-ear-left")).not.toBeInTheDocument();

    // Drag upward within 18px of top snaps back into NOTCH at current X
    await act(async () => {
      await interactionEngine.handleDragMove("FLOATING", -30, 780, 12);
    });
    expect(useIslandStore.getState().dockMode).toBe("NOTCH");
    expect(dockSpy).toHaveBeenCalledWith("NOTCH", 780);
    expect(screen.getByTestId("notch-ear-left")).toBeInTheDocument();
  });

  it("shrinks to 120x8 BUMP mode when hidden and restores NOTCH when bump is clicked", async () => {
    render(<App />);

    await act(async () => {
      await interactionEngine.hideIsland("user_hide");
    });

    expect(useIslandStore.getState().currentState).toBe("HIDDEN");
    expect(useIslandStore.getState().dockMode).toBe("BUMP");
    expect(useIslandStore.getState().dimensions).toEqual({ width: 120, height: 8 });

    const bumpBtn = screen.getByRole("button", { name: "Restore VORTEX notch" });
    expect(bumpBtn).toHaveAttribute("data-dock-mode", "BUMP");
    expect(bumpBtn).toHaveAttribute("data-island-height", "8");

    // Clicking the bump restores the notch cleanly
    fireEvent.click(bumpBtn);
    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("COMPACT");
      expect(useIslandStore.getState().dockMode).toBe("NOTCH");
    });
  });

  it("never moves on pointer hover without mouse button held and renders live Spotify artwork & empty notifications", async () => {
    const moveSpy = vi.spyOn(windowService, "moveIsland");
    render(<App />);

    const compactPill = screen.getByRole("button", {
      name: "Expand VORTEX Dynamic Island",
    });

    // Hovering (buttons = 0) must never trigger drag/move
    fireEvent.pointerMove(compactPill, { buttons: 0, screenX: 800, screenY: 120 });
    expect(moveSpy).not.toHaveBeenCalled();
    expect(useIslandStore.getState().dockMode).toBe("NOTCH");

    // Live Spotify thumbnail renders in CompactView
    const { useWidgetsStore } = await import("../../src/stores/useWidgetsStore");
    act(() => {
      useWidgetsStore.getState().setLiveMedia({
        title: "Blinding Lights",
        artist: "The Weeknd",
        album: "After Hours",
        is_playing: true,
        position_sec: 42,
        duration_sec: 200,
        source_app: "Spotify.exe",
        thumbnail_data_url: "data:image/png;base64,iVBORw0KGgo=",
      });
    });

    const img = screen.getByRole("img", { name: "Album artwork thumbnail" });
    expect(img).toHaveAttribute("src", "data:image/png;base64,iVBORw0KGgo=");

    // Expand and switch to Notifications -> no hardcoded Maya placeholder
    fireEvent.click(compactPill);
    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("EXPANDED");
    });
    fireEvent.click(screen.getByRole("tab", { name: "Switch to Notifications" }));
    expect(await screen.findByText("No new notifications")).toBeInTheDocument();
    expect(screen.queryByText("Maya")).not.toBeInTheDocument();
  });
});
