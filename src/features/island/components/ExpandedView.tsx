import { AnimatePresence, motion } from "motion/react";
import { useRef, type PointerEvent, type WheelEvent } from "react";
import type { DockMode } from "../../../types/island";
import { useSettingsStore } from "../../../stores/useSettingsStore";
import { useUpdaterStore } from "../../../stores/useUpdaterStore";
import { getFadeTransition } from "../animations/animationConfig";
import type { IslandPresentationState } from "../engine/islandStateMachine";
import type { EventPriority, IslandEvent } from "../events/eventTypes";
import { AiUsageView } from "../views/AiUsageView";
import { CalendarView } from "../views/CalendarView";
import { ClipboardView } from "../views/ClipboardView";
import { MediaView } from "../views/MediaView";
import { NotificationsView } from "../views/NotificationsView";
import { SettingsView } from "../views/SettingsView";
import { SoundView } from "../views/SoundView";
import { StopwatchView } from "../views/StopwatchView";
import { SystemView } from "../views/SystemView";
import { TimerView } from "../views/TimerView";
import { EXPANDED_VIEWS, type ExpandedViewId } from "../views/viewRegistry";
import { IslandControls } from "./IslandControls";

interface ExpandedViewProps {
  time: string;
  machineState: IslandPresentationState;
  dockMode: DockMode;
  activeViewId: ExpandedViewId;
  viewDirection: 1 | -1;
  activeEvent: IslandEvent | null;
  queuedCount: number;
  reducedMotion: boolean;
  onTogglePin: () => void;
  onCollapse: () => void;
  onClose: () => void;
  onDismissEvent: () => void;
  onSimulateEvent: (priority: EventPriority) => void;
  onSelectView: (viewId: ExpandedViewId) => void;
  onNextView: () => void;
  onPrevView: () => void;
  onDragMove: (startDockMode: DockMode, deltaY: number, nextX: number, nextY: number) => void;
}

const WHEEL_COOLDOWN_MS = 160;

export function ExpandedView({
  machineState,
  dockMode,
  activeViewId,
  viewDirection,
  activeEvent,
  queuedCount,
  reducedMotion,
  onTogglePin,
  onCollapse,
  onClose,
  onDismissEvent,
  onSimulateEvent,
  onSelectView,
  onNextView,
  onPrevView,
  onDragMove,
}: ExpandedViewProps) {
  const isPinned = machineState === "PINNED";
  const enabledModules = useSettingsStore((s) => s.settings.enabledModules);
  const updateAvailable = useUpdaterStore((s) => s.status === "available");
  const visibleViews = EXPANDED_VIEWS.filter(
    (v) => v.id === "settings" || enabledModules.includes(v.id),
  );
  const lastWheelRef = useRef<number>(0);

  const dragRef = useRef<{
    pointerId: number;
    moved: boolean;
    startScreenX: number;
    startScreenY: number;
    startWinX: number;
    startWinY: number;
    startDockMode: DockMode;
  } | null>(null);

  const handleHeaderPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest("button, input, select")) return;
    dragRef.current = {
      pointerId: e.pointerId,
      moved: false,
      startScreenX: e.screenX,
      startScreenY: e.screenY,
      startWinX: window.screenX || 740,
      startWinY: window.screenY || 0,
      startDockMode: dockMode,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore in jsdom
    }
  };

  const handleHeaderPointerMove = (e: PointerEvent<HTMLDivElement>) => {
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
      onDragMove(drag.startDockMode, dy, drag.startWinX + dx, drag.startWinY + dy);
    }
  };

  const handleHeaderPointerUp = (e: PointerEvent<HTMLDivElement>, allowCollapse: boolean) => {
    const drag = dragRef.current;
    dragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (allowCollapse && drag && !drag.moved) {
      onCollapse();
    }
  };

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (
      target?.closest('[data-horizontal-scroll="true"]') &&
      Math.abs(event.deltaX) > Math.abs(event.deltaY)
    ) {
      return;
    }

    if (Math.abs(event.deltaY) < 4) return;

    const now = Date.now();
    if (now - lastWheelRef.current < WHEEL_COOLDOWN_MS) return;
    lastWheelRef.current = now;

    if (event.deltaY > 0) {
      onNextView();
    } else {
      onPrevView();
    }
  };

  const renderActiveView = () => {
    switch (activeViewId) {
      case "media":
        return <MediaView />;
      case "system":
        return <SystemView />;
      case "notifications":
        return (
          <NotificationsView
            activeEvent={activeEvent}
            queuedCount={queuedCount}
            onDismissEvent={onDismissEvent}
            onSimulateEvent={onSimulateEvent}
          />
        );
      case "sound":
        return <SoundView />;
      case "timer":
        return <TimerView />;
      case "stopwatch":
        return <StopwatchView />;
      case "ai-usage":
        return <AiUsageView />;
      case "calendar":
        return <CalendarView />;
      case "settings":
        return <SettingsView />;
      case "clipboard":
        return <ClipboardView />;
    }
  };

  return (
    <div
      onWheel={handleWheel}
      data-active-view={activeViewId}
      className="flex h-full w-full items-stretch bg-black px-4 py-3"
    >
      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col pr-2">
        {/* Click-to-collapse & Drag Top Bar + Unobtrusive Controls */}
        <div
          data-testid="expanded-drag-header"
          title="Click to collapse or drag to move"
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={(e) => handleHeaderPointerUp(e, true)}
          onPointerCancel={(e) => handleHeaderPointerUp(e, false)}
          onLostPointerCapture={() => {
            dragRef.current = null;
          }}
          onClick={(e) => {
            if (
              e.detail === 0 &&
              !dragRef.current &&
              !(e.target as HTMLElement | null)?.closest("button, input, select")
            ) {
              onCollapse();
            }
          }}
          className="-mt-1 mb-1 flex shrink-0 cursor-pointer items-center justify-between py-1 active:cursor-grabbing"
        >
          <span
            aria-hidden="true"
            className="h-1 w-8 rounded-full bg-white/15"
          />
          <IslandControls
            isPinned={isPinned}
            onTogglePin={onTogglePin}
            onCollapse={onCollapse}
            onClose={onClose}
          />
        </div>

        {/* Animated View Slot */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          {reducedMotion ? (
            <div key={activeViewId} className="h-full w-full">
              {renderActiveView()}
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeViewId}
                initial={{ opacity: 0, y: viewDirection > 0 ? 10 : -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: viewDirection > 0 ? -10 : 10 }}
                transition={getFadeTransition(false)}
                className="h-full w-full"
              >
                {renderActiveView()}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* Right-Edge Vertical Dot Navigation Rail */}
      <div
        role="tablist"
        aria-label="Expanded island views"
        aria-orientation="vertical"
        className="flex shrink-0 flex-col items-center justify-center gap-1.5 pl-1.5"
      >
        {visibleViews.map((view) => {
          const isActive = view.id === activeViewId;
          const showUpdateDot = view.id === "settings" && updateAvailable;
          return (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={`Switch to ${view.label}`}
              title={showUpdateDot ? `${view.label} (Update available)` : view.label}
              data-update-available={showUpdateDot ? "true" : undefined}
              onClick={() => onSelectView(view.id)}
              className={`w-[3px] rounded-full transition-all duration-200 ${
                isActive
                  ? "h-3.5 bg-white"
                  : showUpdateDot
                    ? "h-2 bg-[var(--vortex-accent)]"
                    : "h-1 bg-white/25 hover:bg-white/55"
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
