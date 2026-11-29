import { Volume2, VolumeX } from "lucide-react";
import { useWidgetsStore } from "../../../stores/useWidgetsStore";

export function MixerView() {
  const mixerApps = useWidgetsStore((s) => s.mixerApps);
  const setAppVolume = useWidgetsStore((s) => s.setAppVolume);
  const toggleAppMuted = useWidgetsStore((s) => s.toggleAppMuted);

  return (
    <div className="flex h-full w-full flex-col justify-between pr-1">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold tracking-[0.16em] text-cyan-300/80">
          PER-APP VOLUME MIXER
        </span>
        <span className="text-[10px] text-slate-400">3 active sessions</span>
      </div>

      <div className="flex flex-1 flex-col justify-center gap-2.5 py-1">
        {mixerApps.map((app) => {
          const level = app.muted ? 0 : app.volume;
          return (
            <div
              key={app.id}
              className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2"
            >
              <button
                type="button"
                onClick={() => toggleAppMuted(app.id)}
                aria-label={`${app.muted ? "Unmute" : "Mute"} ${app.name}`}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]"
                style={{ color: app.muted ? "#64748b" : app.accent }}
              >
                {app.muted ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>

              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-100">
                    {app.name}
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-slate-300">
                    {level}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label={`${app.name} volume`}
                  min={0}
                  max={100}
                  value={level}
                  onChange={(e) => setAppVolume(app.id, Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-cyan-400"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
