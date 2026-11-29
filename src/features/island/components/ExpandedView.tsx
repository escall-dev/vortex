import type { IslandPresentationState } from "../engine/islandStateMachine";
import type { EventPriority, IslandEvent } from "../events/eventTypes";
import { EventPresentation } from "./EventPresentation";
import { IslandControls } from "./IslandControls";

interface ExpandedViewProps {
  time: string;
  machineState: IslandPresentationState;
  activeEvent: IslandEvent | null;
  queuedCount: number;
  reducedMotion: boolean;
  onTogglePin: () => void;
  onCollapse: () => void;
  onDismissEvent: () => void;
  onSimulateEvent: (priority: EventPriority) => void;
}

export function ExpandedView({
  time,
  machineState,
  activeEvent,
  queuedCount,
  reducedMotion,
  onTogglePin,
  onCollapse,
  onDismissEvent,
  onSimulateEvent,
}: ExpandedViewProps) {
  const isPinned = machineState === "PINNED";

  return (
    <div className="flex h-full w-full flex-col justify-between px-4 py-3">
      {/* Header: VORTEX identity, state indicator, time, controls */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-full border border-blue-400/40 bg-gradient-to-br from-blue-500/30 via-cyan-500/15 to-transparent shadow-[0_0_12px_rgba(59,130,246,0.35)]">
            <div className="h-2.5 w-2.5 rotate-45 rounded-[3px] bg-gradient-to-tr from-blue-500 to-cyan-300" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-[11px] font-semibold tracking-[0.22em] text-slate-100">
              VORTEX
            </span>
            <span className="mt-0.5 text-[9px] font-medium tracking-[0.14em] text-cyan-300/80">
              {machineState} · {time}
            </span>
          </div>
        </div>

        <IslandControls
          isPinned={isPinned}
          onTogglePin={onTogglePin}
          onCollapse={onCollapse}
        />
      </div>

      {/* Central Event Presentation Surface */}
      <EventPresentation
        activeEvent={activeEvent}
        queuedCount={queuedCount}
        reducedMotion={reducedMotion}
        onDismiss={onDismissEvent}
      />

      {/* Footer: Simulated event triggers for Phase 02 interaction testing */}
      <div className="flex items-center justify-between text-[10px]">
        <span className="tracking-[0.1em] text-slate-400">SIMULATED EVENTS</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSimulateEvent("NORMAL")}
            className="rounded-full border border-blue-400/30 bg-blue-500/10 px-2.5 py-0.5 text-[9px] font-medium tracking-[0.08em] text-blue-200 transition-colors hover:bg-blue-500/25"
          >
            NORMAL
          </button>
          <button
            type="button"
            onClick={() => onSimulateEvent("HIGH")}
            className="rounded-full border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-0.5 text-[9px] font-medium tracking-[0.08em] text-cyan-200 transition-colors hover:bg-cyan-500/25"
          >
            HIGH
          </button>
          <button
            type="button"
            onClick={() => onSimulateEvent("CRITICAL")}
            className="rounded-full border border-rose-400/40 bg-rose-500/15 px-2.5 py-0.5 text-[9px] font-medium tracking-[0.08em] text-rose-200 transition-colors hover:bg-rose-500/30"
          >
            CRITICAL
          </button>
        </div>
      </div>
    </div>
  );
}
