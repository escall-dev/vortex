import { Headphones, SlidersHorizontal, Volume2, VolumeX } from "lucide-react";
import { useAudioStore } from "../../../stores/useAudioStore";

export function SoundView() {
  const masterVolume = useAudioStore((s) => s.masterVolume);
  const masterMuted = useAudioStore((s) => s.masterMuted);
  const outputDeviceName = useAudioStore((s) => s.outputDeviceName);
  const setMasterVolume = useAudioStore((s) => s.setMasterVolume);
  const toggleMasterMute = useAudioStore((s) => s.toggleMasterMute);
  const openSettings = useAudioStore((s) => s.openSettings);

  const effectiveVol = masterMuted ? 0 : masterVolume;

  return (
    <div data-testid="sound-view" className="flex h-full w-full flex-col justify-between pr-1">
      {/* Top Row: Sound + Live Output Device Name */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-[#8E8E93]">
        <span className="shrink-0 font-medium">Sound</span>
        <span
          data-testid="sound-output-device"
          title={outputDeviceName}
          className="truncate text-right"
        >
          {outputDeviceName}
        </span>
      </div>

      {/* Main Dark Charcoal Pill Bar */}
      <div className="flex items-center gap-3 rounded-2xl bg-[#161618] px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => void toggleMasterMute()}
          aria-label={masterMuted ? "Unmute master volume" : "Mute master volume"}
          className="shrink-0 text-white/85 transition-colors hover:text-white"
        >
          {masterMuted ? (
            <VolumeX className="h-4 w-4 text-[#F58220]" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
        </button>

        {/* Custom Orange Track + White Thumb */}
        <div className="relative flex flex-1 items-center">
          <div className="h-[4px] w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[var(--vortex-accent)]"
              style={{ width: `${effectiveVol}%` }}
            />
          </div>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-white shadow"
            style={{ left: `${effectiveVol}%` }}
          />
          <input
            type="range"
            aria-label="Master volume"
            min={0}
            max={100}
            value={effectiveVol}
            onChange={(e) => void setMasterVolume(Number(e.target.value))}
            className="absolute inset-0 h-5 w-full -translate-y-1.5 cursor-pointer opacity-0"
          />
        </div>

        <span
          data-testid="sound-volume-percent"
          className="w-8 text-right text-[11px] font-medium tabular-nums text-[#8E8E93]"
        >
          {effectiveVol}%
        </span>

        <button
          type="button"
          onClick={() => void openSettings("ms-settings:sound")}
          aria-label="Open Windows Sound settings"
          title="Open Windows Sound settings"
          className="flex shrink-0 items-center text-[#8E8E93] transition-colors hover:text-white"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </button>

        <Headphones
          className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
