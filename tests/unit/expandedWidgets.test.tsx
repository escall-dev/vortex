import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import { CalendarView } from "../../src/features/island/views/CalendarView";
import { ClipboardView } from "../../src/features/island/views/ClipboardView";
import {
  formatStopwatchReadout,
  StopwatchView,
} from "../../src/features/island/views/StopwatchView";
import { formatTimerReadout, TimerView } from "../../src/features/island/views/TimerView";
import { windowService } from "../../src/services/native/windowService";
import { useExpandedViewStore } from "../../src/stores/useExpandedViewStore";
import { useWidgetsStore } from "../../src/stores/useWidgetsStore";

describe("Phase 02B Multi-View Switcher, Dynamic Resizing & Interactive Widgets", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    interactionEngine.resetForTest("EXPANDED");
    interactionEngine.setReducedMotionOverride(true);
  });

  afterEach(() => {
    interactionEngine.dispose();
    vi.useRealTimers();
  });

  it("switches views via right-edge dot clicks and calls resize_island with Medium, Standard, and Tall heights", async () => {
    const resizeSpy = vi.spyOn(windowService, "resizeIsland").mockImplementation(
      async (width, height) => ({
        visible: true,
        always_on_top: true,
        width,
        height,
        top_offset: 12,
      }),
    );

    render(<App />);

    // Default view is Media (440x190)
    expect(useExpandedViewStore.getState().activeViewId).toBe("media");

    // Click Sound dot -> Medium (440x130)
    fireEvent.click(screen.getByRole("tab", { name: "Switch to Sound" }));
    await waitFor(() => {
      expect(useExpandedViewStore.getState().activeViewId).toBe("sound");
    });
    expect(resizeSpy).toHaveBeenCalledWith(440, 130);
    expect(await screen.findByLabelText("Master volume")).toBeInTheDocument();

    // Click Calendar dot -> Tall (440x230)
    fireEvent.click(screen.getByRole("tab", { name: "Switch to Calendar" }));
    await waitFor(() => {
      expect(useExpandedViewStore.getState().activeViewId).toBe("calendar");
    });
    expect(resizeSpy).toHaveBeenCalledWith(440, 230);

    // Click AI Usage dot -> Standard (440x190)
    fireEvent.click(screen.getByRole("tab", { name: "Switch to AI Usage" }));
    await waitFor(() => {
      expect(useExpandedViewStore.getState().activeViewId).toBe("ai-usage");
    });
    expect(resizeSpy).toHaveBeenCalledWith(440, 190);
    expect(await screen.findByText("Claude Code")).toBeInTheDocument();
    expect(screen.getByText("Codex")).toBeInTheDocument();

    // Click Volume Mixer dot -> Tall (440x230)
    fireEvent.click(screen.getByRole("tab", { name: "Switch to Volume Mixer" }));
    expect(await screen.findByText("Spotify")).toBeInTheDocument();
    expect(screen.getByText("Chrome")).toBeInTheDocument();
    expect(screen.getByText("Discord")).toBeInTheDocument();
    expect(resizeSpy).toHaveBeenCalledWith(440, 230);
  });

  it("supports mouse wheel view navigation with wrap-around", async () => {
    const { container } = render(<App />);
    const expandedRoot = container.querySelector('[data-active-view="media"]') as HTMLElement;
    expect(expandedRoot).not.toBeNull();

    // Wheel up from first view (media) wraps to last view (clipboard)
    fireEvent.wheel(expandedRoot, { deltaY: -100 });
    await waitFor(() => {
      expect(useExpandedViewStore.getState().activeViewId).toBe("clipboard");
    });

    // Advance clock past wheel cooldown, wheel down wraps back to media
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 500);
    const updatedRoot = container.querySelector('[data-active-view="clipboard"]') as HTMLElement;
    fireEvent.wheel(updatedRoot, { deltaY: 100 });
    await waitFor(() => {
      expect(useExpandedViewStore.getState().activeViewId).toBe("media");
    });
    nowSpy.mockRestore();
  });

  it("runs Countdown Timer with Minutes/Seconds toggle, slider, Start/Pause, and Reset", () => {
    vi.useFakeTimers();
    useWidgetsStore.getState()._reset();

    render(<TimerView />);
    expect(screen.getByTestId("timer-readout")).toHaveTextContent("05:00");

    // Switch to Seconds mode (defaults to 30s)
    fireEvent.click(screen.getByRole("button", { name: "Seconds" }));
    expect(screen.getByTestId("timer-readout")).toHaveTextContent("00:30");

    // Adjust slider to 3 seconds
    fireEvent.change(screen.getByLabelText("Timer duration slider"), {
      target: { value: "3" },
    });
    expect(screen.getByTestId("timer-readout")).toHaveTextContent("00:03");

    // Start countdown
    fireEvent.click(screen.getByRole("button", { name: /Start/i }));
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId("timer-readout")).toHaveTextContent("00:01");

    // Pause
    fireEvent.click(screen.getByRole("button", { name: /Pause/i }));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId("timer-readout")).toHaveTextContent("00:01");

    // Reset restores target duration
    fireEvent.click(screen.getByRole("button", { name: "Reset timer" }));
    expect(screen.getByTestId("timer-readout")).toHaveTextContent("00:03");
    expect(formatTimerReadout(125)).toBe("02:05");
  });

  it("runs Stopwatch with millisecond precision, Pause, and Reset", () => {
    useWidgetsStore.getState()._reset();
    render(<StopwatchView />);
    expect(screen.getByTestId("stopwatch-readout")).toHaveTextContent("00:00.000");

    act(() => {
      useWidgetsStore.getState().toggleStopwatch(1000);
      useWidgetsStore.getState().syncStopwatch(2543);
    });
    expect(screen.getByTestId("stopwatch-readout")).toHaveTextContent("00:01.543");

    act(() => {
      useWidgetsStore.getState().pauseStopwatch(3000);
      useWidgetsStore.getState().syncStopwatch(5000);
    });
    expect(screen.getByTestId("stopwatch-readout")).toHaveTextContent("00:02.000");

    fireEvent.click(screen.getByRole("button", { name: "Reset stopwatch" }));
    expect(screen.getByTestId("stopwatch-readout")).toHaveTextContent("00:00.000");
    expect(formatStopwatchReadout(61_234)).toBe("01:01.234");
  });

  it("renders CalendarView highlighting today and ClipboardView category filtering & clear", () => {
    const { container } = render(<CalendarView />);
    const todayCell = container.querySelector('[data-today="true"]');
    expect(todayCell).not.toBeNull();
    expect(todayCell?.textContent).toBe(String(new Date().getDate()));

    useWidgetsStore.getState()._reset();
    render(<ClipboardView />);
    fireEvent.click(screen.getByRole("button", { name: "Colors" }));
    expect(screen.getByText("#22D3EE")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear clipboard history" }));
    expect(screen.getByText("No clipboard items in Colors")).toBeInTheDocument();
  });
});
