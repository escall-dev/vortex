import { Bell, FlaskConical, Trash2, X } from "lucide-react";
import { useState } from "react";
import {
  formatRelativeTime,
  type NotificationItem,
  type NotificationPriority,
} from "../../../services/native/notificationService";
import { useNotificationStore } from "../../../stores/useNotificationStore";
import type { EventPriority, IslandEvent } from "../events/eventTypes";

interface NotificationsViewProps {
  activeEvent: IslandEvent | null;
  queuedCount: number;
  onDismissEvent: () => void;
  onSimulateEvent: (priority: EventPriority) => void;
}

function priorityAccent(priority: NotificationPriority): string {
  switch (priority) {
    case "CRITICAL":
      return "bg-[#FF453A] text-white";
    case "HIGH":
      return "bg-[#F58220] text-black";
    case "NORMAL":
      return "bg-white/15 text-white";
    case "LOW":
      return "bg-white/10 text-[#8E8E93]";
  }
}

function priorityDot(priority: NotificationPriority): string {
  switch (priority) {
    case "CRITICAL":
      return "bg-[#FF453A]";
    case "HIGH":
      return "bg-[#F58220]";
    case "NORMAL":
      return "bg-white/75";
    case "LOW":
      return "bg-[#6E6E73]";
  }
}

function appInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "V";
  return cleaned.slice(0, 1).toUpperCase();
}

function NotificationHistoryCard({
  item,
  onDismiss,
}: {
  item: NotificationItem;
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      data-testid={`notification-item-${item.id}`}
      className="flex items-start gap-2.5 rounded-xl bg-[#161618] px-2.5 py-2"
    >
      <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#242426] text-[11px] font-semibold text-white">
        {appInitials(item.app_name)}
        <span
          aria-hidden="true"
          className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ring-2 ring-[#161618] ${priorityDot(item.priority)}`}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <span className="truncate font-medium text-[#8E8E93]">{item.app_name}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`rounded px-1 py-[1px] text-[8px] font-semibold ${priorityAccent(item.priority)}`}
            >
              {item.priority}
            </span>
            <span className="tabular-nums text-[#6E6E73]">
              {formatRelativeTime(item.created_at_ms)}
            </span>
          </div>
        </div>
        <p className="truncate text-[11px] font-semibold text-white">{item.title}</p>
        {item.body && (
          <p className="line-clamp-2 text-[10px] leading-snug text-[#A1A1A6]">{item.body}</p>
        )}
      </div>

      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label={`Dismiss notification ${item.title}`}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#8E8E93] transition-colors hover:bg-white/15 hover:text-white"
      >
        <X className="h-2.5 w-2.5" />
      </button>
    </div>
  );
}

export function NotificationsView({
  activeEvent,
  queuedCount,
  onDismissEvent,
  onSimulateEvent,
}: NotificationsViewProps) {
  const items = useNotificationStore((s) => s.items);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const status = useNotificationStore((s) => s.status);
  const dismissNotification = useNotificationStore((s) => s.dismissNotification);
  const clearAll = useNotificationStore((s) => s.clearAll);

  const [showTestControls, setShowTestControls] = useState(false);

  const hasContent = activeEvent !== null || items.length > 0;

  return (
    <div
      data-testid="notifications-view"
      className="flex h-full w-full flex-col justify-between gap-1.5 pr-1"
    >
      {/* Header: Title + Unread Count + Capture Mode + Test Toggle + Clear All */}
      <div className="flex shrink-0 items-center justify-between gap-2 text-[10px]">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#8E8E93]">Notifications</span>
          {unreadCount > 0 && (
            <span
              data-testid="notifications-unread-badge"
              className="rounded-full bg-[#F58220] px-1.5 py-[1px] text-[9px] font-semibold tabular-nums text-black"
            >
              {unreadCount}
            </span>
          )}
          <span
            data-testid="notifications-capture-status"
            title={status.reason}
            className="flex items-center gap-1 rounded-full bg-[#161618] px-1.5 py-[1px] text-[9px] text-[#8E8E93]"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                status.external_capture_active ? "bg-[#F58220]" : "bg-white/35"
              }`}
            />
            {status.external_capture_active ? "Windows Live" : "Local Mode"}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setShowTestControls((prev) => !prev)}
            aria-label="Toggle simulated notification triggers"
            aria-expanded={showTestControls}
            title="Test alerts"
            className={`flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-medium transition-colors ${
              showTestControls
                ? "bg-[#3A2210] text-[#F58220]"
                : "bg-[#161618] text-[#8E8E93] hover:text-white"
            }`}
          >
            <FlaskConical className="h-2.5 w-2.5" />
            <span>Test</span>
          </button>

          {items.length > 0 && (
            <button
              type="button"
              onClick={() => void clearAll()}
              aria-label="Clear all notifications"
              className="flex items-center gap-1 rounded-full bg-[#161618] px-1.5 py-0.5 text-[9px] font-medium text-[#8E8E93] transition-colors hover:bg-white/15 hover:text-white"
            >
              <Trash2 className="h-2.5 w-2.5" />
              <span>Clear All</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Simulated Trigger Row */}
      {showTestControls && (
        <div
          data-testid="notification-test-controls"
          className="flex shrink-0 items-center justify-between rounded-xl bg-[#161618] px-2.5 py-1 text-[9px]"
        >
          <span className="text-[#6E6E73]">Simulate alert:</span>
          <div className="flex items-center gap-1">
            {(["LOW", "NORMAL", "HIGH", "CRITICAL"] as const).map((prio) => (
              <button
                key={prio}
                type="button"
                onClick={() => onSimulateEvent(prio)}
                className="rounded-full bg-black px-2 py-0.5 font-medium text-[#8E8E93] transition-colors hover:bg-[#3A2210] hover:text-[#F58220]"
              >
                {prio}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Event Banner + Scrollable History List */}
      {hasContent ? (
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
          {activeEvent && (
            <div
              data-testid="active-notification-preview"
              className="flex shrink-0 items-start gap-2.5 rounded-xl border border-[#F58220]/30 bg-[#161618] px-2.5 py-2"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2C2C2E]">
                <Bell className="h-4 w-4 text-[#F58220]" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-[9px] text-[#8E8E93]">
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`rounded px-1 py-[1px] font-semibold ${priorityAccent(activeEvent.priority)}`}
                    >
                      {activeEvent.priority}
                    </span>
                    {queuedCount > 0 && (
                      <span className="text-[#F58220]">+{queuedCount}</span>
                    )}
                  </span>
                  <span>now</span>
                </div>
                <p className="truncate text-[12px] font-semibold text-white">
                  {activeEvent.title}
                </p>
                {activeEvent.subtitle && (
                  <p className="line-clamp-2 text-[10px] leading-snug text-[#A1A1A6]">
                    {activeEvent.subtitle}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onDismissEvent}
                aria-label="Dismiss current event"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#8E8E93] hover:text-white"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          )}

          {items.map((item) => (
            <NotificationHistoryCard
              key={item.id}
              item={item}
              onDismiss={(id) => void dismissNotification(id)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-1 items-center gap-3 rounded-2xl bg-[#161618] px-3.5 py-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#242426] text-[#6E6E73]">
            <Bell className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-white">No new notifications</p>
            <p className="text-[10px] text-[#8E8E93]">
              Incoming alerts and system notices will appear here.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
