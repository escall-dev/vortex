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

  const shortWeekday = now.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
  const shortMonth = now.toLocaleDateString("en-US", { month: "short" }).toUpperCase();
  const fullMonthYear = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const dayNumber = now.getDate();
  const clockStr = now.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const cells = buildMonthCells(now.getFullYear(), now.getMonth());

  return (
    <div className="flex h-full w-full items-center gap-4 pr-1">
      {/* Left: WED | NOV, Large White Day Number, Live Clock */}
      <div className="flex w-[124px] shrink-0 flex-col justify-center pl-1">
        <p className="text-[11px] font-medium tracking-[0.14em] text-[#8E8E93]">
          {shortWeekday} <span className="mx-0.5 text-[#48484A]">|</span> {shortMonth}
        </p>
        <div className="my-1 text-[52px] font-light leading-none tabular-nums tracking-tight text-white">
          {dayNumber}
        </div>
        <p className="mt-1 text-[16px] font-medium tabular-nums text-white">{clockStr}</p>
      </div>

      {/* Right: Monthly Calendar Grid */}
      <div className="flex flex-1 flex-col justify-center">
        <p className="mb-1.5 text-[12px] font-semibold text-white">{fullMonthYear}</p>
        <div className="grid grid-cols-7 gap-y-1 text-center text-[10px] font-medium text-[#6E6E73]">
          {WEEKDAYS.map((d, idx) => (
            <span key={`${d}-${idx}`}>{d}</span>
          ))}
        </div>

        <div className="mt-1 grid grid-cols-7 place-items-center gap-y-1 text-[11px] tabular-nums">
          {cells.map((day, idx) => {
            if (day === null) {
              return <span key={`empty-${idx}`} className="h-5 w-5" />;
            }
            const isToday = day === dayNumber;
            return (
              <span
                key={day}
                data-today={isToday ? "true" : undefined}
                className={`flex h-5 w-5 items-center justify-center rounded-full ${
                  isToday
                    ? "bg-white font-bold text-black"
                    : "font-normal text-[#E5E5EA]"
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
