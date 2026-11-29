import { Disc3, FastForward, Pause, Play, Rewind } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { mediaService } from "../../../services/native/mediaService";
import { SIMULATED_TRACKS, useWidgetsStore } from "../../../stores/useWidgetsStore";

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function MediaView() {
  const liveMedia = useWidgetsStore((s) => s.liveMedia);
  const liveMediaSyncedAt = useWidgetsStore((s) => s.liveMediaSyncedAt);
  const setLiveMedia = useWidgetsStore((s) => s.setLiveMedia);
  const trackIndex = useWidgetsStore((s) => s.mediaTrackIndex);
  const simPlaying = useWidgetsStore((s) => s.mediaPlaying);
  const simProgressSec = useWidgetsStore((s) => s.mediaProgressSec);
  const toggleSimPlaying = useWidgetsStore((s) => s.toggleMediaPlaying);
  const nextSimTrack = useWidgetsStore((s) => s.nextMediaTrack);
  const prevSimTrack = useWidgetsStore((s) => s.prevMediaTrack);
  const seekMedia = useWidgetsStore((s) => s.seekMedia);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const fallbackTrack = SIMULATED_TRACKS[trackIndex];
  const isLive = liveMedia !== null;

  const title = isLive ? liveMedia.title : fallbackTrack.title;
  const artist = isLive ? liveMedia.artist || liveMedia.source_app : fallbackTrack.artist;
  const playing = isLive ? liveMedia.is_playing : simPlaying;
  const durationSec = isLive ? Math.max(1, liveMedia.duration_sec) : fallbackTrack.durationSec;

  useEffect(() => {
    if (!isLive || !playing) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [isLive, playing, liveMediaSyncedAt]);

  const elapsedSinceSync =
    isLive && playing ? Math.max(0, (nowMs - liveMediaSyncedAt) / 1000) : 0;
  const progressSec = isLive
    ? Math.min(durationSec, liveMedia.position_sec + elapsedSinceSync)
    : simProgressSec;
  const remainingSec = Math.max(0, durationSec - progressSec);
  const pct = durationSec > 0 ? Math.min(100, (progressSec / durationSec) * 100) : 0;

  const refreshLive = async () => {
    try {
      const updated = await mediaService.getMediaSession();
      setLiveMedia(updated);
    } catch {
      // ignore
    }
  };

  const handlePlayPause = async () => {
    if (isLive) {
      await mediaService.playPause();
      await refreshLive();
    } else {
      toggleSimPlaying();
    }
  };

  const handleNext = async () => {
    if (isLive) {
      await mediaService.next();
      await refreshLive();
    } else {
      nextSimTrack();
    }
  };

  const handlePrev = async () => {
    if (isLive) {
      await mediaService.previous();
      await refreshLive();
    } else {
      prevSimTrack();
    }
  };

  return (
    <div className="flex h-full w-full flex-col justify-between pr-1">
      {/* Top Row: Live Spotify Album Art + Track Info + Crisp White Audio Bars */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {isLive && liveMedia.thumbnail_data_url ? (
            <img
              src={liveMedia.thumbnail_data_url}
              alt={title}
              className="h-12 w-12 shrink-0 rounded-xl border border-white/10 object-cover"
            />
          ) : (
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10"
              style={{
                background: `linear-gradient(145deg, ${fallbackTrack.accentFrom}, ${fallbackTrack.accentTo})`,
              }}
            >
              <Disc3 className={`h-6 w-6 text-white/85 ${playing ? "animate-spin" : ""}`} />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-white">{title}</p>
            <p className="truncate text-[12px] text-[#8E8E93]">{artist}</p>
          </div>
        </div>

        {/* Crisp white audio bars */}
        <div className="flex h-5 items-center gap-[3px] pr-1" aria-label="Simulated audio bars">
          {[8, 16, 11, 14].map((h, i) => (
            <motion.span
              key={i}
              className="w-[2.5px] rounded-full bg-white/85"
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

      {/* Middle Row: Elapsed + Slim Progress Bar + Remaining */}
      <div className="flex items-center gap-2.5">
        <span className="w-8 text-[10px] tabular-nums text-[#8E8E93]">
          {formatSec(progressSec)}
        </span>
        <div className="relative flex flex-1 items-center">
          <div className="h-[4px] w-full overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-white/85" style={{ width: `${pct}%` }} />
          </div>
          {!isLive && (
            <input
              type="range"
              aria-label="Media progress"
              min={0}
              max={durationSec}
              value={progressSec}
              onChange={(e) => seekMedia(Number(e.target.value))}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          )}
        </div>
        <span className="w-9 text-right text-[10px] tabular-nums text-[#8E8E93]">
          -{formatSec(remainingSec)}
        </span>
      </div>

      {/* Bottom Row: Clean Centered White Playback Controls */}
      <div className="flex items-center justify-center gap-9 pb-0.5">
        <button
          type="button"
          onClick={() => void handlePrev()}
          aria-label="Previous track"
          className="text-white/90 transition-transform hover:scale-110 hover:text-white"
        >
          <Rewind className="h-5 w-5 fill-current" />
        </button>
        <button
          type="button"
          onClick={() => void handlePlayPause()}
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
          onClick={() => void handleNext()}
          aria-label="Next track"
          className="text-white/90 transition-transform hover:scale-110 hover:text-white"
        >
          <FastForward className="h-5 w-5 fill-current" />
        </button>
      </div>
    </div>
  );
}
