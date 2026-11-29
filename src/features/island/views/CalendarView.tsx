import { useEffect, useState } from "react";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;

function buildMonthCells(year: number, month: number): (number | null)[] {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array.from({ length: firstDay }, () => null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(d);
  }
  return cells;
}

export function CalendarView() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const weekday = now.toLocaleDateString("en-US", { weekday: "long" }).toUpperCase();
  const monthLabel = now.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  const dayNumber = now.getDate();
  const clockStr = now.toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const cells = buildMonthCells(now.getFullYear(), now.getMonth());

  return (
    <div className="flex h-full w-full items-stretch gap-3 pr-1">
      {/* Left: Weekday, Month, Large Day Number, Live Clock */}
      <div className="flex w-[142px] shrink-0 flex-col justify-between rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
        <div>
          <p className="text-[9px] font-semibold tracking-[0.18em] text-cyan-300">
            {weekday}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-slate-400">{monthLabel}</p>
        </div>

        <div className="my-1 text-[44px] font-bold leading-none tabular-nums tracking-tight text-white">
          {dayNumber}
        </div>

        <div className="rounded-lg border border-blue-400/20 bg-blue-500/10 px-2 py-1 text-center text-[11px] font-semibold tabular-nums tracking-wider text-blue-200">
          {clockStr}
        </div>
      </div>

      {/* Right: Monthly Calendar Grid */}
      <div className="flex flex-1 flex-col justify-between rounded-2xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
        <div className="grid grid-cols-7 gap-y-1 text-center text-[9px] font-semibold text-slate-500">
          {WEEKDAYS.map((d, idx) => (
            <span key={`${d}-${idx}`}>{d}</span>
          ))}
        </div>

        <div className="mt-1 grid flex-1 grid-cols-7 place-items-center gap-y-0.5 text-[10px] tabular-nums">
          {cells.map((day, idx) => {
            if (day === null) {
              return <span key={`empty-${idx}`} className="h-5 w-5" />;
            }
            const isToday = day === dayNumber;
            return (
              <span
                key={day}
                data-today={isToday ? "true" : undefined}
                className={`flex h-5 w-5 items-center justify-center rounded-full font-medium ${
                  isToday
                    ? "bg-gradient-to-tr from-blue-500 to-cyan-400 font-bold text-slate-950 shadow-[0_0_10px_rgba(34,211,238,0.65)]"
                    : "text-slate-300"
                }`}
              >
                {day}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
