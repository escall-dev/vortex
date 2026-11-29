import { useEffect } from "react";
import { useWidgetsStore } from "../../../stores/useWidgetsStore";

export function formatStopwatchReadout(elapsedMs: number): string {
  const safe = Math.max(0, Math.floor(elapsedMs));
  const mins = Math.floor(safe / 60_000);
  const secs = Math.floor((safe % 60_000) / 1000);
  const ms = safe % 1000;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
}

const STOPWATCH_TICKS = 60;
const SCALE_LABELS = [0, 10, 20, 30, 40, 50, 60] as const;

export function StopwatchView() {
  const running = useWidgetsStore((s) => s.stopwatchRunning);
  const elapsedMs = useWidgetsStore((s) => s.stopwatchElapsedMs);
  const toggleStopwatch = useWidgetsStore((s) => s.toggleStopwatch);
  const resetStopwatch = useWidgetsStore((s) => s.resetStopwatch);
  const syncStopwatch = useWidgetsStore((s) => s.syncStopwatch);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => syncStopwatch(Date.now()), 33);
    return () => window.clearInterval(id);
  }, [running, syncStopwatch]);

  const secondsInMinute = (elapsedMs / 1000) % 60;
  const litTicks = Math.floor(secondsInMinute);
  const ratioPct = (secondsInMinute / 60) * 100;

  return (
    <div className="flex h-full w-full flex-col justify-between pr-1">
      <span className="text-[11px] font-medium text-[#8E8E93]">Seconds elapsed</span>

      {/* Scale + Vertical Orange/Dim-Gray Tick Bar + Orange Triangle */}
      <div className="flex flex-col">
        <div className="mb-1 flex justify-between text-[10px] tabular-nums text-[#6E6E73]">
          {SCALE_LABELS.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>

        <div className="flex h-6 items-end justify-between" aria-label="Seconds elapsed bar">
          {Array.from({ length: STOPWATCH_TICKS }).map((_, idx) => {
            const isMajor = idx % 10 === 0;
            const isLit = idx < litTicks || (running && idx === litTicks);
            return (
              <span
                key={idx}
                className={`w-[2px] rounded-full ${isMajor ? "h-6" : "h-4"} ${
                  isLit ? "bg-[#F58220]" : "bg-[#3A2718]"
                }`}
              />
            );
          })}
        </div>

        <div className="relative mt-1 h-2 w-full" aria-hidden="true">
          <span
            className="absolute top-0 -translate-x-1/2 text-[9px] leading-none text-[#F58220]"
            style={{ left: `${ratioPct}%` }}
          >
            ▲
          </span>
        </div>
      </div>

      {/* Bottom Row: Pause/Start + Reset + Large Orange Readout */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleStopwatch()}
            className="rounded-full bg-[#3A2210] px-4 py-1.5 text-[12px] font-semibold text-[#F58220] transition-colors hover:bg-[#4D2D15]"
          >
            {running ? "Pause" : "Start"}
          </button>
          <button
            type="button"
            onClick={resetStopwatch}
            aria-label="Reset stopwatch"
            className="rounded-full bg-[#242426] px-3.5 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#323236]"
          >
            Reset
          </button>
        </div>

        <div
          data-testid="stopwatch-readout"
          className="text-[28px] font-light leading-none tabular-nums tracking-tight text-[#F58220]"
        >
          {formatStopwatchReadout(elapsedMs)}
        </div>
      </div>
    </div>
  );
}
