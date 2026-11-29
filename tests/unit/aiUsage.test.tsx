import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import { AiUsageView } from "../../src/features/island/views/AiUsageView";
import {
  aiUsageService,
  formatTokenCount,
  type AntigravityUsageSnapshot,
} from "../../src/services/native/aiUsageService";
import { useAiUsageStore } from "../../src/stores/useAiUsageStore";

function makeUsageSnapshot(
  overrides: Partial<AntigravityUsageSnapshot> = {},
): AntigravityUsageSnapshot {
  return {
    detected: true,
    log_root: "C:\\Users\\Lenovo\\.gemini\\antigravity\\brain",
    active_model: "Gemini 4 Neon Medium",
    tokens_today: 1_450_000,
    input_tokens_today: 900_000,
    output_tokens_today: 50_000,
    cache_read_tokens_today: 500_000,
    tokens_5h: 820_000,
    tokens_7d: 12_500_000,
    sessions_today: 3,
    turns_today: 42,
    five_hour_percent: 16,
    weekly_percent: 25,
    reset_estimate_ms: 1_795_958_000_000,
    updated_at_ms: 1_795_940_000_000,
    ...overrides,
  };
}

describe("Phase 06B Real AI Usage Tracker (Antigravity Local Logs)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    interactionEngine.resetForTest("EXPANDED");
    interactionEngine.setReducedMotionOverride(true);
    useAiUsageStore.getState()._reset();
  });

  afterEach(() => {
    interactionEngine.dispose();
    useAiUsageStore.getState()._reset();
  });

  it("renders clean No local logs found state when Antigravity log directory is absent", () => {
    render(<AiUsageView />);
    expect(screen.getByTestId("ai-usage-empty-state")).toBeInTheDocument();
    expect(screen.getByText("No local logs found")).toBeInTheDocument();
  });

  it("renders live Antigravity token totals, 5h/7d windows, cache reads, and triggers manual refresh", () => {
    const refreshSpy = vi
      .spyOn(aiUsageService, "getAiUsageSnapshot")
      .mockResolvedValue(makeUsageSnapshot({ tokens_today: 2_300_000 }));

    act(() => {
      useAiUsageStore.getState().applySnapshot(makeUsageSnapshot());
    });

    render(<AiUsageView />);

    expect(screen.getByTestId("ai-usage-antigravity-card")).toBeInTheDocument();
    expect(screen.getByTestId("ai-usage-tokens-today")).toHaveTextContent("1.4M");
    expect(screen.getByTestId("ai-usage-tokens-5h")).toHaveTextContent("820K");
    expect(screen.getByTestId("ai-usage-model")).toHaveTextContent("Gemini 4 Neon Medium");
    expect(screen.getByTestId("ai-usage-sessions")).toHaveTextContent("3s · 42 turns");
    expect(screen.getByTestId("ai-usage-cache-reads")).toHaveTextContent("500K");

    expect(formatTokenCount(0)).toBe("0");
    expect(formatTokenCount(950)).toBe("950");
    expect(formatTokenCount(4_500)).toBe("4.5K");
    expect(formatTokenCount(48_700_000)).toBe("48.7M");

    // Manual refresh triggers getAiUsageSnapshot
    fireEvent.click(screen.getByRole("button", { name: "Refresh AI usage" }));
    expect(refreshSpy).toHaveBeenCalledTimes(1);
  });
});
