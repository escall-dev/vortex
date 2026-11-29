import { RefreshCw, Sparkles } from "lucide-react";
import {
  formatClockTime,
  formatTokenCount,
} from "../../../services/native/aiUsageService";
import { useAiUsageStore } from "../../../stores/useAiUsageStore";

export function AiUsageView() {
  const snapshot = useAiUsageStore((s) => s.snapshot);
  const isLoading = useAiUsageStore((s) => s.isLoading);
  const refreshUsage = useAiUsageStore((s) => s.refreshUsage);

  const detected = snapshot?.detected ?? false;
  const updatedLabel = snapshot?.updated_at_ms
    ? `Updated ${formatClockTime(snapshot.updated_at_ms)}`
    : "Local logs";

  return (
    <div
      data-testid="ai-usage-view"
      className="flex h-full w-full flex-col justify-between gap-1.5 pb-0.5 pr-1"
    >
      {/* Header Row */}
      <div className="flex shrink-0 items-center justify-between gap-2 text-[11px]">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 font-medium text-[#8E8E93]">AI Usage</span>
          {detected && snapshot?.active_model && (
            <span
              data-testid="ai-usage-model"
              title={snapshot.active_model}
              className="truncate text-[10px] text-[#6E6E73]"
            >
              · {snapshot.active_model}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span data-testid="ai-usage-updated" className="text-[10px] text-[#6E6E73]">
            {updatedLabel}
          </span>
          <button
            type="button"
            onClick={() => void refreshUsage()}
            disabled={isLoading}
            aria-label="Refresh AI usage"
            title="Refresh AI usage"
            className="flex h-5 w-5 items-center justify-center rounded-full bg-[#161618] text-[#8E8E93] transition-colors hover:bg-[#3A2210] hover:text-[#F58220] disabled:opacity-50"
          >
            <RefreshCw className={`h-2.5 w-2.5 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {!detected ? (
        <div
          data-testid="ai-usage-empty-state"
          className="flex flex-1 items-center gap-3 rounded-2xl bg-[#161618] px-4 py-3"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#242426] text-[#F58220]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold text-white">No local logs found</p>
            <p className="mt-0.5 text-[10px] text-[#8E8E93]">
              Antigravity session transcripts under ~/.gemini/antigravity/brain will appear here automatically.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-2">
          {/* Left Card: Antigravity Today Summary */}
          <div
            data-testid="ai-usage-antigravity-card"
            className="flex flex-col justify-between rounded-2xl bg-[#161618] px-3 py-2.5"
          >
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#F58220]" />
              <span className="text-[11px] font-semibold text-white">Antigravity</span>
            </div>

            <div className="leading-tight">
              <p
                data-testid="ai-usage-tokens-today"
                className="text-[22px] font-light tabular-nums tracking-tight text-[var(--vortex-accent)]"
              >
                {formatTokenCount(snapshot?.tokens_today ?? 0)}
              </p>
              <p className="text-[10px] text-[#8E8E93]">active tokens today</p>
            </div>

            <div className="flex flex-col gap-0.5 text-[10px]">
              <div className="flex items-center justify-between">
                <span className="text-[#6E6E73]">Last 5 hours</span>
                <span
                  data-testid="ai-usage-tokens-5h"
                  className="font-medium tabular-nums text-white"
                >
                  {formatTokenCount(snapshot?.tokens_5h ?? 0)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6E6E73]">Resets</span>
                <span className="font-medium tabular-nums text-white">
                  {formatClockTime(snapshot?.reset_estimate_ms ?? null)}
                </span>
              </div>
            </div>
          </div>

          {/* Right Card: Rolling Windows & Session Activity */}
          <div className="flex flex-col justify-between rounded-2xl bg-[#161618] px-3 py-2.5">
            <div className="flex items-center justify-between gap-1 text-[10px]">
              <span className="font-semibold text-white">Windows</span>
              <span data-testid="ai-usage-sessions" className="truncate tabular-nums text-[#8E8E93]">
                {snapshot?.sessions_today ?? 0}s · {snapshot?.turns_today ?? 0} turns
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[#8E8E93]">
                    5h · {formatTokenCount(snapshot?.tokens_5h ?? 0)}
                  </span>
                  <span className="font-semibold tabular-nums text-white">
                    {snapshot?.five_hour_percent ?? 0}%
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-[#F58220] transition-all duration-300"
                    style={{ width: `${snapshot?.five_hour_percent ?? 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[#8E8E93]">
                    7d · {formatTokenCount(snapshot?.tokens_7d ?? 0)}
                  </span>
                  <span className="font-semibold tabular-nums text-white">
                    {snapshot?.weekly_percent ?? 0}%
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-300"
                    style={{ width: `${snapshot?.weekly_percent ?? 0}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[#6E6E73]">Cache reads</span>
              <span
                data-testid="ai-usage-cache-reads"
                className="font-semibold tabular-nums text-white"
              >
                {formatTokenCount(snapshot?.cache_read_tokens_today ?? 0)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
