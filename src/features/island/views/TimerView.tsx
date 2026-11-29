import { useEffect } from "react";
import { useWidgetsStore } from "../../../stores/useWidgetsStore";

export function formatTimerReadout(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const TICK_COUNT = 31;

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

  const maxVal = unit === "minutes" ? 30 : 60;
  const labels = unit === "minutes" ? [0, 5, 10, 15, 20, 25, 30] : [0, 10, 20, 30, 40, 50, 60];
  const sliderValue =
    unit === "minutes"
      ? Math.max(1, Math.min(30, Math.round(durationSeconds / 60)))
      : Math.max(1, Math.min(60, durationSeconds));

  const ratio = sliderValue / maxVal;
  const activeTickIndex = Math.round(ratio * (TICK_COUNT - 1));

  return (
    <div className="flex h-full w-full flex-col justify-between pr-1">
      {/* Top Row: Duration + Minutes/Seconds Toggle */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[#8E8E93]">Duration</span>
        <div
          className="inline-flex rounded-full bg-[#1C1C1E] p-0.5"
          role="group"
          aria-label="Timer unit"
        >
          <button
            type="button"
            onClick={() => setTimerUnit("minutes")}
            aria-pressed={unit === "minutes"}
            className={`rounded-full px-3 py-0.5 text-[10px] font-medium transition-colors ${
              unit === "minutes" ? "bg-[#3A3A3C] text-white" : "text-[#8E8E93] hover:text-white"
            }`}
          >
            Minutes
          </button>
          <button
            type="button"
            onClick={() => setTimerUnit("seconds")}
            aria-pressed={unit === "seconds"}
            className={`rounded-full px-3 py-0.5 text-[10px] font-medium transition-colors ${
              unit === "seconds" ? "bg-[#3A3A3C] text-white" : "text-[#8E8E93] hover:text-white"
            }`}
          >
            Seconds
          </button>
        </div>
      </div>

      {/* Middle: Number Scale + Orange/Dim-Gray Vertical Tick Bars + Orange Triangle */}
      <div className="relative flex flex-col">
        <div className="mb-1 flex justify-between text-[10px] tabular-nums">
          {labels.map((num) => (
            <span
              key={num}
              className={
                Math.abs(num - sliderValue) <= (unit === "minutes" ? 1 : 2)
                  ? "font-semibold text-[#F58220]"
                  : "text-[#6E6E73]"
              }
            >
              {num}
            </span>
          ))}
        </div>

        <div className="relative">
          <div className="flex h-6 items-end justify-between" aria-hidden="true">
            {Array.from({ length: TICK_COUNT }).map((_, i) => {
              const isSelected = i === activeTickIndex;
              const isLit = i <= activeTickIndex;
              const isMajor = i % 5 === 0;
              return (
                <span
                  key={i}
                  className={`w-[2px] rounded-full transition-colors ${
                    isSelected ? "h-6" : isMajor ? "h-5" : "h-3.5"
                  } ${isLit ? "bg-[#F58220]" : "bg-[#3A2718]"}`}
                />
              );
            })}
          </div>

          <input
            type="range"
            aria-label="Timer duration slider"
            min={1}
            max={maxVal}
            value={sliderValue}
            onChange={(e) => setTimerSliderValue(Number(e.target.value))}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        {/* Small Orange Triangle Indicator Underneath */}
        <div className="relative mt-1 h-2 w-full" aria-hidden="true">
          <span
            className="absolute top-0 -translate-x-1/2 text-[9px] leading-none text-[#F58220]"
            style={{ left: `${ratio * 100}%` }}
          >
            ▲
          </span>
        </div>
      </div>

      {/* Bottom Row: Start Timer / Pause + Optional Reset + Large Orange Readout */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTimerRunning}
            className="rounded-full bg-[#3A2210] px-4 py-1.5 text-[12px] font-semibold text-[#F58220] transition-colors hover:bg-[#4D2D15]"
          >
            {running ? "Pause" : "Start Timer"}
          </button>
          <button
            type="button"
            onClick={resetTimer}
            aria-label="Reset timer"
            className="rounded-full bg-[#1C1C1E] px-3 py-1.5 text-[11px] font-medium text-[#8E8E93] transition-colors hover:text-white"
          >
            Reset
          </button>
        </div>

        <div
          data-testid="timer-readout"
          className="text-[32px] font-light leading-none tabular-nums tracking-tight text-[#F58220]"
        >
          {formatTimerReadout(remainingSeconds)}
        </div>
      </div>
    </div>
  );
}
