import { Disc3, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { motion } from "motion/react";
import { SIMULATED_TRACKS, useWidgetsStore } from "../../../stores/useWidgetsStore";

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function MediaView() {
  const trackIndex = useWidgetsStore((s) => s.mediaTrackIndex);
  const playing = useWidgetsStore((s) => s.mediaPlaying);
  const progressSec = useWidgetsStore((s) => s.mediaProgressSec);
  const togglePlaying = useWidgetsStore((s) => s.toggleMediaPlaying);
  const nextTrack = useWidgetsStore((s) => s.nextMediaTrack);
  const prevTrack = useWidgetsStore((s) => s.prevMediaTrack);
  const seekMedia = useWidgetsStore((s) => s.seekMedia);

  const track = SIMULATED_TRACKS[trackIndex];

  return (
    <div className="flex h-full w-full flex-col justify-between pr-1">
      {/* Top Row: Album art + Track Info + Animated Audio Bars */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 shadow-lg"
            style={{
              background: `linear-gradient(135deg, ${track.accentFrom}, ${track.accentTo})`,
            }}
          >
            <Disc3 className={`h-6 w-6 text-slate-950 ${playing ? "animate-spin" : ""}`} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-white">{track.title}</p>
            <p className="truncate text-[11px] text-slate-400">
              {track.artist} · {track.album}
            </p>
          </div>
        </div>

        {/* Animated Audio Bars */}
        <div className="flex h-6 items-end gap-[3px] pr-1" aria-label="Simulated audio bars">
          {[10, 18, 14, 20, 12].map((h, i) => (
            <motion.span
              key={i}
              className="w-[3px] rounded-full bg-gradient-to-t from-blue-500 to-cyan-300"
              animate={
                playing
                  ? { height: [5, h, 7, Math.max(6, h - 5), 5] }
                  : { height: 5 }
              }
              transition={{
                duration: 1.1 + i * 0.15,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              style={{ height: 6 }}
            />
          ))}
        </div>
      </div>

      {/* Middle Row: Progress scrub bar with timestamps */}
      <div className="flex flex-col gap-1">
        <input
          type="range"
          aria-label="Media progress"
          min={0}
          max={track.durationSec}
          value={progressSec}
          onChange={(e) => seekMedia(Number(e.target.value))}
          className="h-1.5 w-full cursor-pointer accent-cyan-400"
        />
        <div className="flex justify-between text-[10px] tabular-nums text-slate-400">
          <span>{formatSec(progressSec)}</span>
          <span>{formatSec(track.durationSec)}</span>
        </div>
      </div>

      {/* Bottom Row: Playback Controls */}
      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={prevTrack}
          aria-label="Previous track"
          className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-200 transition-colors hover:bg-white/10"
        >
          <SkipBack className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={togglePlaying}
          aria-label={playing ? "Pause media" : "Play media"}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-tr from-blue-500 to-cyan-400 text-slate-950 shadow-[0_0_14px_rgba(34,211,238,0.45)] transition-transform hover:scale-105"
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={nextTrack}
          aria-label="Next track"
          className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-200 transition-colors hover:bg-white/10"
        >
          <SkipForward className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
