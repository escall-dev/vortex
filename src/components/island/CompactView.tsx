import { Pin } from "lucide-react";
import type { IslandEvent } from "../../features/island/events/eventTypes";
import type { SimulatedActivity } from "../../types/island";
import { ActivityIndicator } from "./ActivityIndicator";

interface CompactViewProps {
  time: string;
  activity: SimulatedActivity;
  active: boolean;
  isPinned?: boolean;
  activeEvent?: IslandEvent | null;
  onExpand?: () => void;
  onTogglePin?: () => void;
}

export function CompactView({
  time,
  activity,
  active,
  isPinned = false,
  activeEvent = null,
  onExpand,
  onTogglePin,
}: CompactViewProps) {
  const statusText = activeEvent ? activeEvent.title : activity.label;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Expand VORTEX Dynamic Island"
      aria-expanded={false}
      onClick={onExpand}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onExpand?.();
        }
      }}
      className="flex h-full w-full cursor-pointer items-center justify-between px-4 transition-colors hover:bg-white/[0.02]"
    >
      {/* Left: VORTEX branding */}
      <div className="flex items-center gap-2.5">
        <div className="relative flex h-7 w-7 items-center justify-center rounded-full border border-blue-400/35 bg-gradient-to-br from-blue-500/25 via-cyan-500/10 to-transparent shadow-[0_0_12px_rgba(59,130,246,0.3)]">
          <div className="h-2.5 w-2.5 rotate-45 rounded-[3px] bg-gradient-to-tr from-blue-500 to-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
        </div>
        <div className="flex flex-col leading-none">
          <span className="text-[11px] font-semibold tracking-[0.22em] text-slate-100">
            VORTEX
          </span>
          <span className="mt-0.5 text-[9px] font-medium tracking-[0.14em] text-cyan-300/75">
            {isPinned ? "PINNED" : "ISLAND"}
          </span>
        </div>
      </div>

      {/* Center: Simulated Activity Indicator + Compact Status */}
      <div className="flex max-w-[165px] items-center gap-2 rounded-full border border-white/[0.06] bg-white/[0.03] px-3 py-1.5">
        <ActivityIndicator mode={activity.mode} active={active} />
        <span className="truncate text-[10px] font-medium tracking-[0.12em] text-slate-300">
          {statusText}
        </span>
      </div>

      {/* Right: Optional Pin indicator + Current Time */}
      <div className="flex items-center gap-1.5 pl-1">
        {isPinned && onTogglePin && (
          <button
            type="button"
            aria-label="Unpin island"
            title="Unpin island"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin();
            }}
            className="flex h-5 w-5 items-center justify-center rounded-full border border-cyan-400/50 bg-cyan-400/15 text-cyan-300"
          >
            <Pin className="h-2.5 w-2.5" />
          </button>
        )}
        <span className="text-[13px] font-semibold tabular-nums tracking-tight text-slate-100">
          {time}
        </span>
      </div>
    </div>
  );
}
