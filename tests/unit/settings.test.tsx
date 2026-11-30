import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import { SettingsView } from "../../src/features/island/views/SettingsView";
import { getDimensionsForView } from "../../src/features/island/views/viewRegistry";
import {
  DEFAULT_USER_SETTINGS,
  settingsService,
} from "../../src/services/native/settingsService";
import { useInteractionStore } from "../../src/stores/useInteractionStore";
import { useSettingsStore } from "../../src/stores/useSettingsStore";

describe("Phase 07 Personalization & Settings — Store, Accent CSS, Module Rail & Controls", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    interactionEngine.resetForTest("EXPANDED");
    interactionEngine.setReducedMotionOverride(true);
    useSettingsStore.getState()._reset();
  });

  afterEach(() => {
    interactionEngine.dispose();
    useSettingsStore.getState()._reset();
  });

  it("registers Settings view in viewRegistry at 440x230", () => {
    expect(getDimensionsForView("settings")).toEqual({ width: 440, height: 230 });
  });

  it("updates root CSS --vortex-accent variable and interaction store when settings change", async () => {
    const updateSpy = vi
      .spyOn(settingsService, "updateSettings")
      .mockImplementation(async (s) => s);
    const resetSpy = vi
      .spyOn(settingsService, "resetSettings")
      .mockResolvedValue({ ...DEFAULT_USER_SETTINGS });

    render(<SettingsView />);

    // Select Electric Cyan accent swatch
    fireEvent.click(screen.getByRole("button", { name: "Accent Electric Cyan" }));
    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue("--vortex-accent")).toBe(
        "#00D2FF",
      );
    });
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ accentColor: "#00D2FF" }),
    );

    // Change Reduced Motion to On -> updates useInteractionStore
    fireEvent.click(screen.getByRole("button", { name: "on" }));
    expect(useInteractionStore.getState().reducedMotionOverride).toBe(true);

    // Change Global Shortcut preset
    fireEvent.change(screen.getByLabelText("Global shortcut preset"), {
      target: { value: "Ctrl+Shift+Space" },
    });
    expect(useSettingsStore.getState().settings.globalShortcut).toBe("Ctrl+Shift+Space");

    // Launch at Startup defaults to true; toggling turns it off
    expect(useSettingsStore.getState().settings.launchAtStartup).toBe(true);
    fireEvent.click(screen.getByRole("switch", { name: "Launch at startup" }));
    expect(useSettingsStore.getState().settings.launchAtStartup).toBe(false);

    // Reset to Defaults restores Warm Orange, default shortcut, and Launch at Startup
    fireEvent.click(screen.getByRole("button", { name: "Reset settings to defaults" }));
    await waitFor(() => {
      expect(useSettingsStore.getState().settings.accentColor).toBe("#F58220");
    });
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(useSettingsStore.getState().settings.launchAtStartup).toBe(true);
    expect(document.documentElement.style.getPropertyValue("--vortex-accent")).toBe("#F58220");
  });

  it("filters the right-edge dot navigation rail in ExpandedView using enabledModules while keeping Settings accessible", async () => {
    vi.spyOn(settingsService, "updateSettings").mockImplementation(async (s) => s);

    act(() => {
      useSettingsStore.getState().applySettings({
        ...DEFAULT_USER_SETTINGS,
        enabledModules: ["media", "system"],
      });
    });

    render(<App />);

    expect(screen.getByRole("tab", { name: "Switch to Media" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Switch to System" })).toBeInTheDocument();
    // Settings is ALWAYS accessible even when not listed in enabledModules
    expect(screen.getByRole("tab", { name: "Switch to Settings" })).toBeInTheDocument();

    // Disabled modules are hidden from the dot rail
    expect(screen.queryByRole("tab", { name: "Switch to Calendar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Switch to Timer" })).not.toBeInTheDocument();
  });
});
