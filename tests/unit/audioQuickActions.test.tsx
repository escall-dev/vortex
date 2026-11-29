import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import { SoundView } from "../../src/features/island/views/SoundView";
import {
  EXPANDED_VIEWS,
  getDimensionsForView,
} from "../../src/features/island/views/viewRegistry";
import {
  audioService,
  type AudioSnapshot,
} from "../../src/services/native/audioService";
import { useAudioStore } from "../../src/stores/useAudioStore";

function makeAudioSnapshot(overrides: Partial<AudioSnapshot> = {}): AudioSnapshot {
  return {
    master_volume: 0.64,
    master_muted: false,
    output_device_name: "Speakers (Realtek Audio)",
    output_devices: [
      { id: "dev-1", name: "Speakers (Realtek Audio)", is_default: true },
    ],
    mic_muted: false,
    mic_available: true,
    sessions: [],
    timestamp_ms: 1_700_000_000_000,
    ...overrides,
  };
}

describe("Phase 06 Real WASAPI Sound Controls", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    interactionEngine.resetForTest("EXPANDED");
    interactionEngine.setReducedMotionOverride(true);
    useAudioStore.getState()._reset();
  });

  afterEach(() => {
    interactionEngine.dispose();
    useAudioStore.getState()._reset();
  });

  it("keeps Sound in viewRegistry at 440x130 and excludes Quick Actions and Volume Mixer", () => {
    expect(getDimensionsForView("sound")).toEqual({ width: 440, height: 130 });
    const ids = EXPANDED_VIEWS.map((v) => v.id as string);
    expect(ids).not.toContain("quick-actions");
    expect(ids).not.toContain("mixer");
  });

  it("connects SoundView to useAudioStore for live master volume, mute toggle, and output device", () => {
    const volSpy = vi.spyOn(audioService, "setMasterVolume").mockResolvedValue(0.82);
    const muteSpy = vi.spyOn(audioService, "setMasterMute").mockResolvedValue(true);

    act(() => {
      useAudioStore.getState().applySnapshot(makeAudioSnapshot());
    });

    render(<SoundView />);

    expect(screen.getByTestId("sound-output-device")).toHaveTextContent("Speakers (Realtek Audio)");
    expect(screen.getByTestId("sound-volume-percent")).toHaveTextContent("64%");

    fireEvent.change(screen.getByLabelText("Master volume"), {
      target: { value: "82" },
    });
    expect(volSpy).toHaveBeenCalledWith(0.82);
    expect(screen.getByTestId("sound-volume-percent")).toHaveTextContent("82%");

    fireEvent.click(screen.getByRole("button", { name: "Mute master volume" }));
    expect(muteSpy).toHaveBeenCalledWith(true);
    expect(screen.getByTestId("sound-volume-percent")).toHaveTextContent("0%");
  });
});
