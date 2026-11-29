import { Headphones, LayoutGrid, Volume2, VolumeX } from "lucide-react";
import { AUDIO_OUTPUTS, useWidgetsStore } from "../../../stores/useWidgetsStore";

export function SoundView() {
  const masterVolume = useWidgetsStore((s) => s.masterVolume);
  const masterMuted = useWidgetsStore((s) => s.masterMuted);
  const audioOutput = useWidgetsStore((s) => s.audioOutput);
  const setMasterVolume = useWidgetsStore((s) => s.setMasterVolume);
  const toggleMasterMuted = useWidgetsStore((s) => s.toggleMasterMuted);
  const setAudioOutput = useWidgetsStore((s) => s.setAudioOutput);

  const effectiveVol = masterMuted ? 0 : masterVolume;

  return (
    <div className="flex h-full w-full flex-col justify-between pr-1">
      {/* Top Row: Sound + Output Device Name */}
      <div className="flex items-center justify-between text-[11px] text-[#8E8E93]">
        <span className="font-medium">Sound</span>
        <span className="truncate">{audioOutput}</span>
      </div>

      {/* Main Dark Charcoal Pill Bar */}
      <div className="flex items-center gap-3 rounded-2xl bg-[#161618] px-3.5 py-2.5">
        <button
          type="button"
          onClick={toggleMasterMuted}
          aria-label={masterMuted ? "Unmute master volume" : "Mute master volume"}
          className="shrink-0 text-white/85 transition-colors hover:text-white"
        >
          {masterMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>

        {/* Custom Orange Track + White Thumb */}
        <div className="relative flex flex-1 items-center">
          <div className="h-[4px] w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[#F58220]"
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
            onChange={(e) => setMasterVolume(Number(e.target.value))}
            className="absolute inset-0 h-5 w-full -translate-y-1.5 cursor-pointer opacity-0"
          />
        </div>

        <span className="w-8 text-right text-[11px] font-medium tabular-nums text-[#8E8E93]">
          {effectiveVol}%
        </span>

        <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" aria-hidden="true" />

        <div className="relative flex items-center">
          <Headphones className="pointer-events-none h-3.5 w-3.5 text-[#8E8E93]" />
          <select
            aria-label="Audio output device"
            value={audioOutput}
            onChange={(e) => setAudioOutput(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            {AUDIO_OUTPUTS.map((dev) => (
              <option key={dev} value={dev} className="bg-black text-white">
                {dev}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
