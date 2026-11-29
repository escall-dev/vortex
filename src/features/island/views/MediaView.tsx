import { Disc3, FastForward, Music2, Pause, Play, Rewind } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useMediaStore } from "../../../stores/useMediaStore";

export function formatMediaTime(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function MediaView() {
  const session = useMediaStore((s) => s.session);
  const syncedAtMs = useMediaStore((s) => s.syncedAtMs);
  const playPause = useMediaStore((s) => s.playPause);
  const nextTrack = useMediaStore((s) => s.nextTrack);
  const previousTrack = useMediaStore((s) => s.previousTrack);
  const seek = useMediaStore((s) => s.seek);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const hasSession = session !== null;
  const playing = session?.is_playing ?? false;
  const durationSec = session?.duration_sec ?? 0;

  // Smooth local timeline interpolation while playing without polling Rust
  useEffect(() => {
    if (!hasSession || !playing) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [hasSession, playing, syncedAtMs]);

  if (!session) {
    return (
      <div
        data-testid="media-empty-state"
        className="flex h-full w-full flex-col justify-between pr-1"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#161618]">
              <Music2 className="h-5 w-5 text-[#8E8E93]" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold text-white">No Media Playing</p>
              <p className="truncate text-[12px] text-[#8E8E93]">
                Start playback in any Windows app
              </p>
            </div>
          </div>

          <div className="flex h-5 items-center gap-[3px] pr-1" aria-label="Media waveform">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="h-1 w-[2.5px] rounded-full bg-white/25" />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="w-8 text-[10px] tabular-nums text-[#6E6E73]">0:00</span>
          <div className="h-[4px] flex-1 overflow-hidden rounded-full bg-white/10" />
          <span className="w-9 text-right text-[10px] tabular-nums text-[#6E6E73]">-0:00</span>
        </div>

        <div className="flex items-center justify-center gap-9 pb-0.5">
          <button
            type="button"
            disabled
            aria-label="Previous track"
            className="cursor-not-allowed text-white/30"
          >
            <Rewind className="h-5 w-5 fill-current" />
          </button>
          <button
            type="button"
            disabled
            aria-label="Play media"
            className="cursor-not-allowed text-white/30"
          >
            <Play className="ml-0.5 h-6 w-6 fill-current" />
          </button>
          <button
            type="button"
            disabled
            aria-label="Next track"
            className="cursor-not-allowed text-white/30"
          >
            <FastForward className="h-5 w-5 fill-current" />
          </button>
        </div>
      </div>
    );
  }

  const elapsedSinceSync = playing ? Math.max(0, (nowMs - syncedAtMs) / 1000) : 0;
  const rawProgress = session.position_sec + elapsedSinceSync;
  const progressSec = durationSec > 0 ? Math.min(durationSec, rawProgress) : rawProgress;
  const remainingSec = durationSec > 0 ? Math.max(0, durationSec - progressSec) : 0;
  const pct = durationSec > 0 ? Math.min(100, (progressSec / durationSec) * 100) : 0;
  const subtitle = session.artist || session.album || session.source_app || "Now Playing";

  return (
    <div data-testid="media-live-view" className="flex h-full w-full flex-col justify-between pr-1">
      {/* Top Row: Album Art + Live Track Info + Waveform */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {session.thumbnail_data_url ? (
            <img
              src={session.thumbnail_data_url}
              alt={session.title}
              data-testid="media-artwork-img"
              className="h-12 w-12 shrink-0 rounded-xl border border-white/10 object-cover"
            />
          ) : (
            <div
              data-testid="media-artwork-fallback"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#161618]"
            >
              <Disc3
                className={`h-6 w-6 text-[#F58220] ${playing ? "animate-spin" : ""}`}
              />
            </div>
          )}
          <div className="min-w-0">
            <p data-testid="media-title" className="truncate text-[14px] font-semibold text-white">
              {session.title}
            </p>
            <p data-testid="media-artist" className="truncate text-[12px] text-[#8E8E93]">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Crisp white/orange waveform bars */}
        <div className="flex h-5 items-center gap-[3px] pr-1" aria-label="Media waveform">
          {[8, 16, 11, 14].map((h, i) => (
            <motion.span
              key={i}
              className={`w-[2.5px] rounded-full ${playing ? "bg-[#F58220]" : "bg-white/40"}`}
              animate={
                playing ? { height: [4, h, 6, Math.max(5, h - 4), 4] } : { height: 4 }
              }
              transition={{
                duration: 1.0 + i * 0.14,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              style={{ height: 6 }}
            />
          ))}
        </div>
      </div>

      {/* Middle Row: Elapsed + Scrubbable Progress Bar + Remaining */}
      <div className="flex items-center gap-2.5">
        <span data-testid="media-elapsed" className="w-8 text-[10px] tabular-nums text-[#8E8E93]">
          {formatMediaTime(progressSec)}
        </span>
        <div className="relative flex flex-1 items-center">
          <div className="h-[4px] w-full overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-white/85" style={{ width: `${pct}%` }} />
          </div>
          {durationSec > 0 && (
            <input
              type="range"
              aria-label="Media progress"
              min={0}
              max={durationSec}
              value={Math.floor(progressSec)}
              onChange={(e) => void seek(Number(e.target.value))}
              className="absolute inset-0 h-5 w-full -translate-y-1.5 cursor-pointer opacity-0"
            />
          )}
        </div>
        <span
          data-testid="media-remaining"
          className="w-9 text-right text-[10px] tabular-nums text-[#8E8E93]"
        >
          -{formatMediaTime(remainingSec)}
        </span>
      </div>

      {/* Bottom Row: Clean Centered White Transport Controls */}
      <div className="flex items-center justify-center gap-9 pb-0.5">
        <button
          type="button"
          onClick={() => void previousTrack()}
          aria-label="Previous track"
          className="text-white/90 transition-transform hover:scale-110 hover:text-white"
        >
          <Rewind className="h-5 w-5 fill-current" />
        </button>
        <button
          type="button"
          onClick={() => void playPause()}
          aria-label={playing ? "Pause media" : "Play media"}
          className="text-white transition-transform hover:scale-110"
        >
          {playing ? (
            <Pause className="h-6 w-6 fill-current" />
          ) : (
            <Play className="ml-0.5 h-6 w-6 fill-current" />
          )}
        </button>
        <button
          type="button"
          onClick={() => void nextTrack()}
          aria-label="Next track"
          className="text-white/90 transition-transform hover:scale-110 hover:text-white"
        >
          <FastForward className="h-5 w-5 fill-current" />
        </button>
      </div>
    </div>
  );
}
