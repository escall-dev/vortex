import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import { ClipboardView } from "../../src/features/island/views/ClipboardView";
import {
  clipboardService,
  type ClipboardEntry,
} from "../../src/services/native/clipboardService";
import { useClipboardStore } from "../../src/stores/useClipboardStore";

function makeEntry(overrides: Partial<ClipboardEntry>): ClipboardEntry {
  return {
    id: "clip-1",
    kind: "Text",
    title: "Note",
    preview: "Hello VORTEX",
    content: "Hello VORTEX",
    meta: "2 words",
    hex: null,
    width: null,
    height: null,
    thumbnail_data_url: null,
    starred: false,
    created_at_ms: Date.now(),
    ...overrides,
  };
}

describe("Phase 06C Real Clipboard History — Store, Filtering & Click-to-Copy", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    interactionEngine.resetForTest("EXPANDED");
    interactionEngine.setReducedMotionOverride(true);
    useClipboardStore.getState()._reset();
  });

  afterEach(() => {
    interactionEngine.dispose();
    useClipboardStore.getState()._reset();
  });

  it("renders clean empty state when no clipboard items match category", () => {
    render(<ClipboardView />);
    expect(screen.getByTestId("clipboard-empty-state")).toHaveTextContent(
      "No clipboard items in All",
    );
  });

  it("filters by category, supports click-to-copy feedback, star toggle, delete, and preserves starred items on Clear", async () => {
    const copySpy = vi.spyOn(clipboardService, "copyItem").mockResolvedValue(true);
    const pinSpy = vi.spyOn(clipboardService, "togglePin").mockResolvedValue(null);
    const delSpy = vi.spyOn(clipboardService, "deleteItem").mockResolvedValue(null);
    const clearSpy = vi.spyOn(clipboardService, "clearHistory").mockResolvedValue(null);

    const items: ClipboardEntry[] = [
      makeEntry({
        id: "c-color",
        kind: "Colors",
        title: "#F58220",
        preview: "#F58220",
        content: "#F58220",
        meta: "RGB(245, 130, 32)",
        hex: "#F58220",
        starred: true,
      }),
      makeEntry({
        id: "c-link",
        kind: "Links",
        title: "github.com",
        preview: "/tauri-apps/tauri",
        content: "https://github.com/tauri-apps/tauri",
        meta: "github.com",
      }),
      makeEntry({
        id: "c-text",
        kind: "Text",
        title: "Release note",
        preview: "Ship Phase 06C",
        content: "Ship Phase 06C",
        meta: "3 words",
      }),
      makeEntry({
        id: "c-img",
        kind: "Images",
        title: "1920 × 1080",
        preview: "1920 × 1080",
        content: "1920 × 1080",
        meta: "Image",
        width: 1920,
        height: 1080,
        thumbnail_data_url: "data:image/bmp;base64,Qk0=",
      }),
    ];

    act(() => {
      useClipboardStore.getState().applyHistory(items);
    });

    render(<ClipboardView />);

    // All 4 items visible in "All"
    expect(screen.getByTestId("clipboard-card-c-color")).toBeInTheDocument();
    expect(screen.getByTestId("clipboard-card-c-link")).toBeInTheDocument();
    expect(screen.getByTestId("clipboard-card-c-text")).toBeInTheDocument();
    expect(screen.getByTestId("clipboard-card-c-img")).toBeInTheDocument();

    // Filter to Colors
    fireEvent.click(screen.getByRole("button", { name: "Colors" }));
    expect(screen.getByTestId("clipboard-card-c-color")).toBeInTheDocument();
    expect(screen.queryByTestId("clipboard-card-c-link")).not.toBeInTheDocument();

    // Click-to-copy shows Copied feedback
    fireEvent.click(screen.getByTestId("clipboard-card-c-color"));
    expect(copySpy).toHaveBeenCalledWith("c-color");
    expect(await screen.findByTestId("clipboard-copied-c-color")).toBeInTheDocument();

    // Back to All -> delete c-text, toggle star on c-link
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Release note" }));
    expect(delSpy).toHaveBeenCalledWith("c-text");
    expect(screen.queryByTestId("clipboard-card-c-text")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Toggle star for github.com" }));
    expect(pinSpy).toHaveBeenCalledWith("c-link");

    // Clear removes unstarred c-img while preserving starred c-color and c-link
    fireEvent.click(screen.getByRole("button", { name: "Clear clipboard history" }));
    expect(clearSpy).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByTestId("clipboard-card-c-img")).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("clipboard-card-c-color")).toBeInTheDocument();
    expect(screen.getByTestId("clipboard-card-c-link")).toBeInTheDocument();
  });
});
