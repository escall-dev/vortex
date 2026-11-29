import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect } from "react";
import { useWidgetsStore } from "../../../stores/useWidgetsStore";

export function formatStopwatchReadout(elapsedMs: number): string {
  const safe = Math.max(0, Math.floor(elapsedMs));
  const mins = Math.floor(safe / 60_000);
  const secs = Math.floor((safe % 60_000) / 1000);
  const ms = safe % 1000;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
}

const STOPWATCH_TICKS = 30;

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
  const litTicks = Math.floor((secondsInMinute / 60) * STOPWATCH_TICKS);

  return (
    <div className="flex h-full w-full flex-col justify-between pr-1">
      {/* Top Row: Label + Large Millisecond Readout */}
      <div className="flex items-baseline justify-between">
        <span className="text-[10px] font-semibold tracking-[0.16em] text-cyan-300/80">
          STOPWATCH
        </span>
        <div
          data-testid="stopwatch-readout"
          className="text-[28px] font-bold leading-none tabular-nums tracking-tight text-white"
        >
          {formatStopwatchReadout(elapsedMs)}
        </div>
      </div>

      {/* Middle Row: Live seconds-elapsed tick-mark bar */}
      <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
        <div className="flex h-6 items-end justify-between gap-[2px]" aria-label="Seconds elapsed bar">
          {Array.from({ length: STOPWATCH_TICKS }).map((_, idx) => {
            const isMajor = idx % 5 === 0;
            const isLit = idx < litTicks || (running && idx === litTicks);
            return (
              <span
                key={idx}
                className={`w-[2.5px] rounded-full transition-colors ${
                  isMajor ? "h-5" : "h-3"
                } ${
                  isLit
                    ? "bg-gradient-to-t from-blue-500 to-cyan-300 shadow-[0_0_6px_rgba(34,211,238,0.6)]"
                    : "bg-white/15"
                }`}
              />
            );
          })}
        </div>
        <div className="mt-1 flex justify-between text-[9px] tabular-nums text-slate-500">
          <span>0s</span>
          <span>15s</span>
          <span>30s</span>
          <span>45s</span>
          <span>60s</span>
        </div>
      </div>

      {/* Bottom Row: Pause/Start + Reset */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-slate-400">
          {running ? "Running" : elapsedMs > 0 ? "Paused" : "Ready"}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetStopwatch}
            aria-label="Reset stopwatch"
            className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => toggleStopwatch()}
            className="flex items-center gap-1.5 rounded-full border border-blue-400/40 bg-blue-500/20 px-3.5 py-1 text-[11px] font-semibold text-blue-100 transition-colors hover:bg-blue-500/30"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? "Pause" : "Start"}
          </button>
        </div>
      </div>
    </div>
  );
}
