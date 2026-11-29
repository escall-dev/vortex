import { Disc3, Pin } from "lucide-react";
import { motion } from "motion/react";
import { useRef, type PointerEvent } from "react";
import type { IslandEvent } from "../../features/island/events/eventTypes";
import { SIMULATED_TRACKS, useWidgetsStore } from "../../stores/useWidgetsStore";
import type { DockMode, SimulatedActivity } from "../../types/island";

interface CompactViewProps {
  time: string;
  activity: SimulatedActivity;
  active: boolean;
  isPinned?: boolean;
  dockMode?: DockMode;
  activeEvent?: IslandEvent | null;
  onExpand?: () => void;
  onTogglePin?: () => void;
  onDragMove?: (startDockMode: DockMode, deltaY: number, nextX: number, nextY: number) => void;
}

const VISUALIZER_BARS = [6, 12, 9, 13] as const;

export function CompactView({
  time,
  active,
  isPinned = false,
  dockMode = "NOTCH",
  onExpand,
  onTogglePin,
  onDragMove,
}: CompactViewProps) {
  const liveMedia = useWidgetsStore((s) => s.liveMedia);
  const trackIndex = useWidgetsStore((s) => s.mediaTrackIndex);
  const simPlaying = useWidgetsStore((s) => s.mediaPlaying);
  const track = SIMULATED_TRACKS[trackIndex];
  const isPlaying = liveMedia ? liveMedia.is_playing : simPlaying;

  const dragRef = useRef<{
    pointerId: number;
    moved: boolean;
    startScreenX: number;
    startScreenY: number;
    startWinX: number;
    startWinY: number;
    startDockMode: DockMode;
  } | null>(null);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest("button")) return;

    dragRef.current = {
      pointerId: e.pointerId,
      moved: false,
      startScreenX: e.screenX,
      startScreenY: e.screenY,
      startWinX: window.screenX || 836,
      startWinY: window.screenY || 0,
      startDockMode: dockMode,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // jsdom / unsupported environments
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    if ((e.buttons & 1) === 0) {
      dragRef.current = null;
      return;
    }

    const dx = e.screenX - drag.startScreenX;
    const dy = e.screenY - drag.startScreenY;
    if (Math.hypot(dx, dy) > 6) {
      drag.moved = true;
      onDragMove?.(drag.startDockMode, dy, drag.startWinX + dx, drag.startWinY + dy);
    }
  };

  const endDrag = (e: PointerEvent<HTMLDivElement>, allowClick: boolean) => {
    const drag = dragRef.current;
    dragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (allowClick && drag && !drag.moved) {
      onExpand?.();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Expand VORTEX Dynamic Island"
      aria-expanded={false}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => endDrag(e, true)}
      onPointerCancel={(e) => endDrag(e, false)}
      onLostPointerCapture={() => {
        dragRef.current = null;
      }}
      onClick={(e) => {
        if (e.detail === 0 && !dragRef.current) {
          onExpand?.();
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onExpand?.();
        }
      }}
      className="flex h-full w-full cursor-pointer items-center justify-between px-3"
    >
      {/* Far Left: Compact Album Artwork Thumbnail */}
      {liveMedia?.thumbnail_data_url ? (
        <img
          src={liveMedia.thumbnail_data_url}
          alt={liveMedia.title}
          aria-label="Album artwork thumbnail"
          className="h-5 w-5 shrink-0 rounded-[5px] object-cover"
        />
      ) : (
        <div
          aria-label="Album artwork thumbnail"
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px]"
          style={{
            background: `linear-gradient(135deg, ${track.accentFrom}, ${track.accentTo})`,
          }}
        >
          <Disc3 className="h-3 w-3 text-black/85" />
        </div>
      )}

      {/* Screen-reader accessible time without visual clutter */}
      <span className="sr-only">{time}</span>

      {/* Far Right: Optional Unpin + Live Audio Visualizer */}
      <div className="flex items-center gap-1.5">
        {isPinned && onTogglePin && (
          <button
            type="button"
            aria-label="Unpin island"
            title="Unpin island"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin();
            }}
            className="flex h-4 w-4 items-center justify-center rounded-full bg-[#3A2210] text-[#F58220]"
          >
            <Pin className="h-2.5 w-2.5" />
          </button>
        )}

        <div
          className="flex h-4 items-center gap-[2px]"
          aria-label="Live audio visualizer"
        >
          {VISUALIZER_BARS.map((peak, idx) => (
            <motion.span
              key={idx}
              className="w-[2px] rounded-full bg-[#F58220]"
              animate={
                active && isPlaying
                  ? { height: [3, peak, 4, Math.max(4, peak - 4), 3] }
                  : { height: 3 }
              }
              transition={{
                duration: 0.95 + idx * 0.14,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              style={{ height: 3 }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
