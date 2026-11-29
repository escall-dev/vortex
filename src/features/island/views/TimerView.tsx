import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect } from "react";
import { useWidgetsStore } from "../../../stores/useWidgetsStore";

export function formatTimerReadout(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const TICK_COUNT = 25;

export function TimerView() {
  const unit = useWidgetsStore((s) => s.timerUnit);
  const durationSeconds = useWidgetsStore((s) => s.timerDurationSeconds);
  const remainingSeconds = useWidgetsStore((s) => s.timerRemainingSeconds);
  const running = useWidgetsStore((s) => s.timerRunning);
  const setTimerUnit = useWidgetsStore((s) => s.setTimerUnit);
  const setTimerSliderValue = useWidgetsStore((s) => s.setTimerSliderValue);
  const toggleTimerRunning = useWidgetsStore((s) => s.toggleTimerRunning);
  const resetTimer = useWidgetsStore((s) => s.resetTimer);
  const tickTimer = useWidgetsStore((s) => s.tickTimer);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => tickTimer(), 1000);
    return () => window.clearInterval(id);
  }, [running, tickTimer]);

  const sliderValue =
    unit === "minutes"
      ? Math.max(1, Math.round(durationSeconds / 60))
      : Math.max(1, Math.min(60, durationSeconds));

  const progressRatio =
    durationSeconds > 0 ? remainingSeconds / durationSeconds : 0;
  const activeTicks = Math.round(progressRatio * TICK_COUNT);

  return (
    <div className="flex h-full w-full flex-col justify-between pr-1">
      {/* Top Row: Minutes / Seconds toggle + Digital Readout */}
      <div className="flex items-center justify-between">
        <div
          className="inline-flex rounded-full border border-white/10 bg-white/[0.04] p-0.5"
          role="group"
          aria-label="Timer unit"
        >
          <button
            type="button"
            onClick={() => setTimerUnit("minutes")}
            aria-pressed={unit === "minutes"}
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
              unit === "minutes"
                ? "bg-blue-500/30 text-cyan-200"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Minutes
          </button>
          <button
            type="button"
            onClick={() => setTimerUnit("seconds")}
            aria-pressed={unit === "seconds"}
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
              unit === "seconds"
                ? "bg-blue-500/30 text-cyan-200"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Seconds
          </button>
        </div>

        <div
          data-testid="timer-readout"
          className="text-[28px] font-bold leading-none tabular-nums tracking-tight text-white"
        >
          {formatTimerReadout(remainingSeconds)}
        </div>
      </div>

      {/* Middle Row: Interactive horizontal tick-mark slider */}
      <div className="relative flex flex-col gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2">
        <div className="flex h-5 items-end justify-between gap-[3px]" aria-hidden="true">
          {Array.from({ length: TICK_COUNT }).map((_, i) => {
            const isMajor = i % 5 === 0;
            const isLit = i < activeTicks;
            return (
              <span
                key={i}
                className={`w-[2px] rounded-full transition-colors ${
                  isMajor ? "h-4" : "h-2.5"
                } ${
                  isLit
                    ? "bg-gradient-to-t from-blue-500 to-cyan-300"
                    : "bg-white/15"
                }`}
              />
            );
          })}
        </div>
        <input
          type="range"
          aria-label="Timer duration slider"
          min={1}
          max={60}
          value={sliderValue}
          onChange={(e) => setTimerSliderValue(Number(e.target.value))}
          className="h-1.5 w-full cursor-pointer accent-cyan-400"
        />
      </div>

      {/* Bottom Row: Start/Pause + Reset */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-slate-400">
          Target: {sliderValue} {unit === "minutes" ? "min" : "sec"}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetTimer}
            aria-label="Reset timer"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:border-white/25 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleTimerRunning}
            className="flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/20 px-3.5 py-1 text-[11px] font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/30"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? "Pause" : "Start"}
          </button>
        </div>
      </div>
    </div>
  );
}
