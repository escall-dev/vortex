import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CompactView } from "../../src/components/island/CompactView";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import { MediaView } from "../../src/features/island/views/MediaView";
import {
  mediaService,
  type MediaSessionSnapshot,
} from "../../src/services/native/mediaService";
import { useEventStore } from "../../src/stores/useEventStore";
import { useMediaStore } from "../../src/stores/useMediaStore";

function makeMedia(
  overrides: Partial<MediaSessionSnapshot> = {},
): MediaSessionSnapshot {
  return {
    title: "Starboy",
    artist: "The Weeknd",
    album: "Starboy",
    playback_status: "PLAYING",
    is_playing: true,
    position_sec: 45,
    duration_sec: 230,
    source_app: "Spotify.exe",
    thumbnail_data_url: "data:image/png;base64,iVBORw0KGgo=",
    track_key: "Spotify.exe|Starboy|The Weeknd|Starboy",
    timestamp_ms: 1_700_000_000_000,
    ...overrides,
  };
}

describe("Phase 04 Media Integration — Store, Live Controls & Fallback", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    interactionEngine.resetForTest("EXPANDED");
    interactionEngine.setReducedMotionOverride(true);
    useMediaStore.getState()._reset();
  });

  afterEach(() => {
    interactionEngine.dispose();
    useMediaStore.getState()._reset();
  });

  it("renders clean fallback UI when no media session is active", () => {
    render(<MediaView />);

    expect(screen.getByTestId("media-empty-state")).toBeInTheDocument();
    expect(screen.getByText("No Media Playing")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous track" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Play media" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next track" })).toBeDisabled();
  });

  it("renders live metadata, artwork, scrubbing, and invokes transport commands", async () => {
    const playPauseSpy = vi.spyOn(mediaService, "playPause").mockResolvedValue(true);
    const nextSpy = vi.spyOn(mediaService, "nextTrack").mockResolvedValue(true);
    const prevSpy = vi.spyOn(mediaService, "previousTrack").mockResolvedValue(true);
    const seekSpy = vi.spyOn(mediaService, "seek").mockResolvedValue(true);
    vi.spyOn(mediaService, "getMediaSnapshot").mockResolvedValue(
      makeMedia({ is_playing: false, playback_status: "PAUSED" }),
    );

    act(() => {
      useMediaStore.getState().applySnapshot(makeMedia());
    });

    render(<MediaView />);

    expect(screen.getByTestId("media-title")).toHaveTextContent("Starboy");
    expect(screen.getByTestId("media-artist")).toHaveTextContent("The Weeknd");
    expect(screen.getByTestId("media-artwork-img")).toHaveAttribute(
      "src",
      "data:image/png;base64,iVBORw0KGgo=",
    );
    expect(screen.getByTestId("media-elapsed")).toHaveTextContent("0:45");

    // Scrub timeline -> calls mediaService.seek and optimistically updates store
    fireEvent.change(screen.getByLabelText("Media progress"), {
      target: { value: "120" },
    });
    expect(seekSpy).toHaveBeenCalledWith(120);
    expect(useMediaStore.getState().session?.position_sec).toBe(120);

    // Transport controls
    fireEvent.click(screen.getByRole("button", { name: "Previous track" }));
    fireEvent.click(screen.getByRole("button", { name: "Pause media" }));
    fireEvent.click(screen.getByRole("button", { name: "Next track" }));

    expect(prevSpy).toHaveBeenCalledTimes(1);
    expect(playPauseSpy).toHaveBeenCalledTimes(1);
    expect(nextSpy).toHaveBeenCalledTimes(1);
  });

  it("renders clean artwork fallback in MediaView when thumbnail is absent", () => {
    act(() => {
      useMediaStore
        .getState()
        .applySnapshot(makeMedia({ thumbnail_data_url: null, playback_status: "PAUSED", is_playing: false }));
    });

    render(<MediaView />);
    expect(screen.getByTestId("media-artwork-fallback")).toBeInTheDocument();
    expect(screen.queryByTestId("media-artwork-img")).not.toBeInTheDocument();
  });

  it("displays live album artwork in CompactView from useMediaStore", () => {
    act(() => {
      useMediaStore.getState().applySnapshot(makeMedia());
    });

    render(
      <CompactView
        time="15:45"
        activity={{ mode: "STANDBY", label: "CORE ACTIVE" }}
        active={true}
      />,
    );

    const thumb = screen.getByRole("img", { name: "Album artwork thumbnail" });
    expect(thumb).toHaveAttribute("src", "data:image/png;base64,iVBORw0KGgo=");
  });

  it("dispatches a NORMAL priority event on track change when island is in BUMP/HIDDEN and playing", () => {
    interactionEngine.resetForTest("HIDDEN", "BUMP");
    const dispatchSpy = vi.spyOn(interactionEngine, "dispatchIslandEvent");

    // Initial track sets baseline (no event on first load)
    act(() => {
      useMediaStore.getState().applySnapshot(makeMedia());
    });
    expect(dispatchSpy).not.toHaveBeenCalled();

    // Switching to a new playing track while HIDDEN/BUMP dispatches NORMAL event
    act(() => {
      useMediaStore.getState().applySnapshot(
        makeMedia({
          title: "After Hours",
          artist: "The Weeknd",
          album: "After Hours",
          track_key: "Spotify.exe|After Hours|The Weeknd|After Hours",
        }),
      );
    });

    expect(dispatchSpy).toHaveBeenCalledTimes(1);
    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        priority: "NORMAL",
        title: "After Hours",
        subtitle: "The Weeknd",
        wakeIfHidden: false,
      }),
    );
    expect(useEventStore.getState().activeEvent?.title).toBe("After Hours");
  });
});
