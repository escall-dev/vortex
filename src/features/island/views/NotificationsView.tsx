import { Bell, X } from "lucide-react";
import type { EventPriority, IslandEvent } from "../events/eventTypes";

interface NotificationsViewProps {
  activeEvent: IslandEvent | null;
  queuedCount: number;
  onDismissEvent: () => void;
  onSimulateEvent: (priority: EventPriority) => void;
}

export function NotificationsView({
  activeEvent,
  queuedCount,
  onDismissEvent,
  onSimulateEvent,
}: NotificationsViewProps) {
  return (
    <div className="flex h-full w-full flex-col justify-between pr-1">
      {activeEvent ? (
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2C2C2E] text-white">
            <Bell className="h-5 w-5 text-[#F58220]" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-[10px] text-[#8E8E93]">
              <span className="flex items-center gap-1.5">
                <span>{activeEvent.priority}</span>
                {queuedCount > 0 && (
                  <span className="text-[#F58220]">+{queuedCount}</span>
                )}
              </span>
              <span>now</span>
            </div>
            <p className="truncate text-[13px] font-semibold text-white">
              {activeEvent.title}
            </p>
            {activeEvent.subtitle && (
              <p className="line-clamp-2 text-[11px] leading-snug text-[#A1A1A6]">
                {activeEvent.subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onDismissEvent}
            aria-label="Dismiss current event"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#8E8E93] hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <div className="flex flex-1 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1C1C1E] text-[#6E6E73]">
            <Bell className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-white">No new notifications</p>
            <p className="text-[10px] text-[#8E8E93]">
              Incoming push alerts will appear here.
            </p>
          </div>
        </div>
      )}

      {/* Subtle Simulated Event Triggers */}
      <div className="flex items-center justify-end gap-1.5 pt-1 text-[9px]">
        {(["NORMAL", "HIGH", "CRITICAL"] as const).map((prio) => (
          <button
            key={prio}
            type="button"
            onClick={() => onSimulateEvent(prio)}
            className="rounded-full bg-[#1C1C1E] px-2 py-0.5 font-medium text-[#8E8E93] transition-colors hover:bg-[#3A2210] hover:text-[#F58220]"
          >
            {prio}
          </button>
        ))}
      </div>
    </div>
  );
}
