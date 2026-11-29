interface AiQuotaCard {
  name: string;
  tokens: string;
  fiveHourPct: number;
  weeklyPct: number;
  resetIn: string;
  accentClass: string;
}

const SIMULATED_AI_QUOTAS: readonly AiQuotaCard[] = [
  {
    name: "Claude Code",
    tokens: "148.2K tok",
    fiveHourPct: 42,
    weeklyPct: 28,
    resetIn: "Resets in 2h 14m",
    accentClass: "from-cyan-400 to-blue-500",
  },
  {
    name: "Codex",
    tokens: "96.4K tok",
    fiveHourPct: 64,
    weeklyPct: 35,
    resetIn: "Resets in 3h 40m",
    accentClass: "from-blue-400 to-indigo-400",
  },
];

export function AiUsageView() {
  return (
    <div className="grid h-full w-full grid-cols-2 gap-2.5 pr-1">
      {SIMULATED_AI_QUOTAS.map((item) => (
        <div
          key={item.name}
          className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.03] p-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-white">{item.name}</span>
            <span className="text-[10px] font-medium tabular-nums text-cyan-300">
              {item.tokens}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <div>
              <div className="flex justify-between text-[9px] text-slate-400">
                <span>5-hour limit</span>
                <span className="tabular-nums text-slate-200">{item.fiveHourPct}%</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${item.accentClass}`}
                  style={{ width: `${item.fiveHourPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[9px] text-slate-400">
                <span>Weekly limit</span>
                <span className="tabular-nums text-slate-200">{item.weeklyPct}%</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-white/40"
                  style={{ width: `${item.weeklyPct}%` }}
                />
              </div>
            </div>
          </div>

          <span className="text-[9px] text-slate-500">{item.resetIn}</span>
        </div>
      ))}
    </div>
  );
}
