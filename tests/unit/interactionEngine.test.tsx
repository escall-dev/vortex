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

  it("expands on compact click, resizes native window, and collapses on Escape", async () => {
    const resizeSpy = vi.spyOn(windowService, "resizeIsland").mockResolvedValue({
      visible: true,
      always_on_top: true,
      width: 440,
      height: 176,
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
    expect(resizeSpy).toHaveBeenCalledWith(440, 176);
    expect(screen.getByText("Interaction Engine Ready")).toBeInTheDocument();

    resizeSpy.mockResolvedValueOnce({
      visible: true,
      always_on_top: true,
      width: 380,
      height: 64,
      top_offset: 12,
    });

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("COMPACT");
    });
    expect(resizeSpy).toHaveBeenCalledWith(380, 64);
  });

  it("supports pin/unpin interaction and simulated event presentation/dismissal", async () => {
    render(<App />);

    // Expand
    fireEvent.click(screen.getByRole("button", { name: "Expand VORTEX Dynamic Island" }));
    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("EXPANDED");
    });

    // Dispatch simulated HIGH event from ExpandedView button
    fireEvent.click(screen.getByRole("button", { name: "HIGH" }));
    await waitFor(() => {
      expect(screen.getByText("Simulated Priority Update")).toBeInTheDocument();
    });

    // Pin from Expanded controls
    fireEvent.click(screen.getByRole("button", { name: "Pin island" }));
    await waitFor(() => {
      expect(useIslandStore.getState().currentState).toBe("PINNED");
    });
    expect(screen.getByText("PINNED")).toBeInTheDocument();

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
    const section = screen.getByLabelText("VORTEX Dynamic Island");
    expect(section).toHaveAttribute("data-reduced-motion", "true");

    await act(async () => {
      await interactionEngine.showIsland("user_show", "COMPACT");
    });

    // With reduced motion, APPEARING completes immediately into COMPACT
    expect(useIslandStore.getState().currentState).toBe("COMPACT");

    await act(async () => {
      await interactionEngine.hideIsland("user_hide");
    });

    expect(useIslandStore.getState().currentState).toBe("HIDDEN");
  });

  it("synchronizes native visibility and rolls back on native show failure", async () => {
    interactionEngine.resetForTest("HIDDEN");
    interactionEngine.setReducedMotionOverride(true);

    // Native visibility sync brings HIDDEN -> COMPACT
    interactionEngine.syncFromNativeVisibility(true, true);
    expect(useIslandStore.getState().currentState).toBe("COMPACT");
    expect(useIslandStore.getState().visible).toBe(true);

    // Native visibility sync brings COMPACT -> HIDDEN
    interactionEngine.syncFromNativeVisibility(false, true);
    expect(useIslandStore.getState().currentState).toBe("HIDDEN");
    expect(useIslandStore.getState().visible).toBe(false);

    // Native show failure rolls back cleanly without leaving inconsistent frontend state
    vi.spyOn(windowService, "showIsland").mockRejectedValueOnce(
      new Error("native show failed"),
    );
    const ok = await interactionEngine.showIsland("user_show", "COMPACT");
    expect(ok).toBe(false);
    expect(useIslandStore.getState().currentState).toBe("HIDDEN");
    expect(useIslandStore.getState().visible).toBe(false);
    expect(useIslandStore.getState().lastError).toContain("native show failed");
  });
});
