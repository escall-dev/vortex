import { Volume2, VolumeX } from "lucide-react";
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
      {/* Master Volume Slider + Percentage */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggleMasterMuted}
          aria-label={masterMuted ? "Unmute master volume" : "Mute master volume"}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-blue-400/30 bg-blue-500/15 text-cyan-200 transition-colors hover:bg-blue-500/25"
        >
          {masterMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>

        <input
          type="range"
          aria-label="Master volume"
          min={0}
          max={100}
          value={effectiveVol}
          onChange={(e) => setMasterVolume(Number(e.target.value))}
          className="h-1.5 flex-1 cursor-pointer accent-cyan-400"
        />

        <span className="w-10 text-right text-[13px] font-semibold tabular-nums text-white">
          {effectiveVol}%
        </span>
      </div>

      {/* Audio Output Selector */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-1.5">
        <span className="text-[10px] font-medium tracking-[0.1em] text-slate-400">
          OUTPUT
        </span>
        <select
          aria-label="Audio output device"
          value={audioOutput}
          onChange={(e) => setAudioOutput(e.target.value)}
          className="max-w-[235px] truncate rounded-md bg-transparent text-[11px] font-medium text-cyan-200 outline-none"
        >
          {AUDIO_OUTPUTS.map((dev) => (
            <option key={dev} value={dev} className="bg-[#0a0d14] text-slate-100">
              {dev}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
