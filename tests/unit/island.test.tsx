import { render, screen } from "@testing-library/react";
import { describe, expect, it, beforeEach } from "vitest";
import { CompactView } from "../../src/components/island/CompactView";
import { formatLocalTime } from "../../src/hooks/useClock";
import { useIslandStore } from "../../src/stores/useIslandStore";

describe("VORTEX Phase 01 Island Core", () => {
  beforeEach(() => {
    useIslandStore.setState({
      visible: true,
      alwaysOnTop: true,
      initialized: false,
      simulatedActivity: { mode: "STANDBY", label: "CORE ACTIVE" },
    });
  });

  it("formats local time as HH:MM", () => {
    const sample = new Date(2026, 10, 29, 9, 5, 0);
    expect(formatLocalTime(sample)).toBe("09:05");
  });

  it("updates Zustand store visibility and status", () => {
    const store = useIslandStore.getState();
    expect(store.visible).toBe(true);

    store.setVisible(false);
    expect(useIslandStore.getState().visible).toBe(false);

    store.setStatus({
      visible: true,
      always_on_top: true,
      width: 380,
      height: 64,
      top_offset: 12,
    });
    expect(useIslandStore.getState().initialized).toBe(true);
    expect(useIslandStore.getState().visible).toBe(true);
  });

  it("renders VORTEX branding, simulated status, and clock in CompactView", () => {
    render(
      <CompactView
        time="14:35"
        activity={{ mode: "READY", label: "SYSTEM READY" }}
        active={true}
      />,
    );

    expect(screen.getByText("VORTEX")).toBeInTheDocument();
    expect(screen.getByText("ISLAND")).toBeInTheDocument();
    expect(screen.getByText("SYSTEM READY")).toBeInTheDocument();
    expect(screen.getByText("14:35")).toBeInTheDocument();
    expect(screen.getByLabelText("Simulated activity: ready")).toBeInTheDocument();
  });
});
