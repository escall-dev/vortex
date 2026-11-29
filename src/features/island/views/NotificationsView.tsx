import { Bell, X } from "lucide-react";
import type { EventPriority, IslandEvent } from "../events/eventTypes";

interface NotificationsViewProps {
  activeEvent: IslandEvent | null;
  queuedCount: number;
  onDismissEvent: () => void;
  onSimulateEvent: (priority: EventPriority) => void;
}

const PRIORITY_BADGE: Record<EventPriority, string> = {
  CRITICAL: "border-rose-400/50 bg-rose-500/20 text-rose-200",
  HIGH: "border-cyan-400/50 bg-cyan-500/20 text-cyan-200",
  NORMAL: "border-blue-400/40 bg-blue-500/15 text-blue-200",
  LOW: "border-white/15 bg-white/[0.06] text-slate-300",
};

export function NotificationsView({
  activeEvent,
  queuedCount,
  onDismissEvent,
  onSimulateEvent,
}: NotificationsViewProps) {
  const sender = activeEvent ? activeEvent.title : "VORTEX Mail · Alex Rivera";
  const preview =
    activeEvent?.subtitle ??
    "Design review notes uploaded for the Windows 11 island build.";
  const timestamp = activeEvent ? activeEvent.priority : "Just now";

  return (
    <div className="flex h-full w-full flex-col justify-between pr-1">
      {/* Compact Alert Card */}
      <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.035] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-200">
            <Bell className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-[11px] font-semibold text-white">
                {sender}
              </span>
              {activeEvent ? (
                <span
                  className={`rounded-full border px-1.5 py-0.2 text-[8px] font-semibold tracking-wider ${PRIORITY_BADGE[activeEvent.priority]}`}
                >
                  {timestamp}
                </span>
              ) : (
                <span className="shrink-0 text-[9px] text-slate-400">{timestamp}</span>
              )}
              {queuedCount > 0 && (
                <span className="shrink-0 text-[9px] text-cyan-300">
                  +{queuedCount}
                </span>
              )}
            </div>
            <p className="truncate text-[10px] text-slate-400">{preview}</p>
          </div>
        </div>

        {activeEvent && (
          <button
            type="button"
            onClick={onDismissEvent}
            aria-label="Dismiss current event"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-400 hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Simulated Priority Triggers (Phase 02 compatibility) */}
      <div className="flex items-center justify-between text-[9px]">
        <span className="tracking-[0.12em] text-slate-500">SIMULATE ALERT</span>
        <div className="flex items-center gap-1.5">
          {(["NORMAL", "HIGH", "CRITICAL"] as const).map((prio) => (
            <button
              key={prio}
              type="button"
              onClick={() => onSimulateEvent(prio)}
              className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-medium text-slate-200 transition-colors hover:border-cyan-400/40 hover:text-cyan-200"
            >
              {prio}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
