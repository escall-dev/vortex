import { AnimatePresence, motion } from "motion/react";
import { useRef, type WheelEvent } from "react";
import { getFadeTransition } from "../animations/animationConfig";
import type { IslandPresentationState } from "../engine/islandStateMachine";
import type { EventPriority, IslandEvent } from "../events/eventTypes";
import { AiUsageView } from "../views/AiUsageView";
import { CalendarView } from "../views/CalendarView";
import { ClipboardView } from "../views/ClipboardView";
import { MediaView } from "../views/MediaView";
import { MixerView } from "../views/MixerView";
import { NotificationsView } from "../views/NotificationsView";
import { SoundView } from "../views/SoundView";
import { StopwatchView } from "../views/StopwatchView";
import { TimerView } from "../views/TimerView";
import {
  EXPANDED_VIEWS,
  getExpandedView,
  type ExpandedViewId,
} from "../views/viewRegistry";
import { IslandControls } from "./IslandControls";

interface ExpandedViewProps {
  time: string;
  machineState: IslandPresentationState;
  activeViewId: ExpandedViewId;
  viewDirection: 1 | -1;
  activeEvent: IslandEvent | null;
  queuedCount: number;
  reducedMotion: boolean;
  onTogglePin: () => void;
  onCollapse: () => void;
  onDismissEvent: () => void;
  onSimulateEvent: (priority: EventPriority) => void;
  onSelectView: (viewId: ExpandedViewId) => void;
  onNextView: () => void;
  onPrevView: () => void;
}

const WHEEL_COOLDOWN_MS = 160;

export function ExpandedView({
  time,
  machineState,
  activeViewId,
  viewDirection,
  activeEvent,
  queuedCount,
  reducedMotion,
  onTogglePin,
  onCollapse,
  onDismissEvent,
  onSimulateEvent,
  onSelectView,
  onNextView,
  onPrevView,
}: ExpandedViewProps) {
  const isPinned = machineState === "PINNED";
  const activeDef = getExpandedView(activeViewId);
  const lastWheelRef = useRef<number>(0);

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
      case "mixer":
        return <MixerView />;
      case "clipboard":
        return <ClipboardView />;
    }
  };

  return (
    <div
      onWheel={handleWheel}
      data-active-view={activeViewId}
      className="flex h-full w-full items-stretch px-3.5 py-2.5"
    >
      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col gap-2 pr-2.5">
        {/* Compact Header */}
        <div className="flex shrink-0 items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-full border border-blue-400/40 bg-gradient-to-br from-blue-500/30 via-cyan-500/15 to-transparent">
              <div className="h-2 w-2 rotate-45 rounded-[2px] bg-gradient-to-tr from-blue-500 to-cyan-300" />
            </div>
            <div className="flex items-baseline gap-1.5 leading-none">
              <span className="text-[10px] font-semibold tracking-[0.2em] text-slate-100">
                VORTEX
              </span>
              <span className="text-[9px] font-medium tracking-[0.12em] text-cyan-300/85">
                {activeDef.label.toUpperCase()}
              </span>
              <span className="text-[9px] tabular-nums text-slate-500">
                · {time}
              </span>
            </div>
          </div>

          <IslandControls
            isPinned={isPinned}
            onTogglePin={onTogglePin}
            onCollapse={onCollapse}
          />
        </div>

        {/* Animated View Slot */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeViewId}
              initial={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: viewDirection > 0 ? 10 : -10 }
              }
              animate={{ opacity: 1, y: 0 }}
              exit={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: viewDirection > 0 ? -10 : 10 }
              }
              transition={getFadeTransition(reducedMotion)}
              className="h-full w-full"
            >
              {renderActiveView()}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Right-Edge Vertical Dot Navigation Rail */}
      <div
        role="tablist"
        aria-label="Expanded island views"
        aria-orientation="vertical"
        className="flex shrink-0 flex-col items-center justify-center gap-1.5 border-l border-white/[0.06] pl-2"
      >
        {EXPANDED_VIEWS.map((view) => {
          const isActive = view.id === activeViewId;
          return (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={`Switch to ${view.label}`}
              title={view.label}
              onClick={() => onSelectView(view.id)}
              className={`w-1.5 rounded-full transition-all duration-200 ${
                isActive
                  ? "h-4 bg-gradient-to-b from-cyan-300 to-blue-500 shadow-[0_0_8px_rgba(34,211,238,0.85)]"
                  : "h-1.5 bg-white/20 hover:bg-white/45"
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
