export function AiUsageView() {
  return (
    <div className="flex h-full w-full flex-col justify-between gap-2 pr-1">
      {/* Header Row */}
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#8E8E93]">AI Usage</span>
        <span className="text-[10px] text-[#6E6E73]">Updated 1:35 PM</span>
      </div>

      {/* Two Side-by-Side Dark Charcoal Inner Cards */}
      <div className="grid flex-1 grid-cols-2 gap-2.5">
        {/* Claude Code Card */}
        <div className="flex flex-col justify-between rounded-2xl bg-[#161618] p-3">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#F58220]" />
            <span className="text-[11px] font-semibold text-white">Claude Code</span>
          </div>

          <div className="my-0.5 leading-tight">
            <p className="text-[24px] font-light tabular-nums tracking-tight text-[#F58220]">
              48.7M
            </p>
            <p className="text-[10px] text-[#8E8E93]">tokens today</p>
          </div>

          <div className="flex flex-col gap-0.5 text-[10px]">
            <div className="flex items-center justify-between">
              <span className="text-[#6E6E73]">Last 5 hours</span>
              <span className="font-medium tabular-nums text-white">48.7M</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6E6E73]">Resets</span>
              <span className="font-medium tabular-nums text-white">3:00 PM</span>
            </div>
          </div>
        </div>

        {/* Codex Card */}
        <div className="flex flex-col justify-between rounded-2xl bg-[#161618] p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#3B82F6]" />
              <span className="text-[11px] font-semibold text-white">Codex</span>
            </div>
            <span className="text-[10px] text-[#6E6E73]">Plus</span>
          </div>

          <div className="flex flex-col gap-2">
            <div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-[#8E8E93]">5-hour limit</span>
                <span className="font-semibold tabular-nums text-white">0%</span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-white" style={{ width: "0%" }} />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-[#8E8E93]">Weekly · Sat</span>
                <span className="font-semibold tabular-nums text-white">33%</span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-white" style={{ width: "33%" }} />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[#6E6E73]">Today</span>
            <span className="font-semibold tabular-nums text-white">0</span>
          </div>
        </div>
      </div>
    </div>
  );
}
