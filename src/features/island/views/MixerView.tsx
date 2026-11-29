import { Headphones, Volume2, VolumeX } from "lucide-react";
import { useWidgetsStore } from "../../../stores/useWidgetsStore";

export function MixerView() {
  const mixerApps = useWidgetsStore((s) => s.mixerApps);
  const setAppVolume = useWidgetsStore((s) => s.setAppVolume);
  const toggleAppMuted = useWidgetsStore((s) => s.toggleAppMuted);

  return (
    <div className="flex h-full w-full flex-col justify-between pr-1">
      <div className="flex items-center justify-between text-[11px] text-[#8E8E93]">
        <span className="font-medium">Apps</span>
      </div>

      <div className="flex flex-1 flex-col justify-center gap-4 py-1">
        {mixerApps.map((app) => {
          const level = app.muted ? 0 : app.volume;
          return (
            <div key={app.id} className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => toggleAppMuted(app.id)}
                aria-label={`${app.muted ? "Unmute" : "Mute"} ${app.name}`}
                className="shrink-0 text-[#8E8E93] transition-colors hover:text-white"
              >
                {app.muted ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>

              <span className="w-[62px] shrink-0 truncate text-[12px] font-medium text-white">
                {app.name}
              </span>

              <div className="relative flex flex-1 items-center">
                <div className="h-[4px] w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-[#F58220]"
                    style={{ width: `${level}%` }}
                  />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-white shadow"
                  style={{ left: `${level}%` }}
                />
                <input
                  type="range"
                  aria-label={`${app.name} volume`}
                  min={0}
                  max={100}
                  value={level}
                  onChange={(e) => setAppVolume(app.id, Number(e.target.value))}
                  className="absolute inset-0 h-5 w-full -translate-y-1.5 cursor-pointer opacity-0"
                />
              </div>

              <span className="w-9 text-right text-[11px] tabular-nums text-[#8E8E93]">
                {level}%
              </span>

              <Headphones className="h-3.5 w-3.5 shrink-0 text-[#6E6E73]" aria-hidden="true" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
