import { useCallback, useEffect } from "react";
import { CompactView } from "../components/island/CompactView";
import { IslandContainer } from "../components/island/IslandContainer";
import { ExpandedView } from "../features/island/components/ExpandedView";
import { interactionEngine } from "../features/island/engine/interactionEngine";
import type { EventPriority } from "../features/island/events/eventTypes";
import { useReducedMotionPreference } from "../features/island/hooks/useReducedMotionPreference";
import type { ExpandedViewId } from "../features/island/views/viewRegistry";
import { useAiUsageSync } from "../hooks/useAiUsageSync";
import { useAudioSync } from "../hooks/useAudioSync";
import { useClipboardSync } from "../hooks/useClipboardSync";
import { useClock } from "../hooks/useClock";
import { useMediaSync } from "../hooks/useMediaSync";
import { useNotificationSync } from "../hooks/useNotificationSync";
import { useSettingsSync } from "../hooks/useSettingsSync";
import { useSimulatedActivity } from "../hooks/useSimulatedActivity";
import { useSystemSync } from "../hooks/useSystemSync";
import { useUpdaterSync } from "../hooks/useUpdaterSync";
import {
  subscribeToGlobalShortcut,
  subscribeToVisibilityChanges,
} from "../services/events/islandEvents";
import { useEventStore } from "../stores/useEventStore";
import { useExpandedViewStore } from "../stores/useExpandedViewStore";
import { useIslandStore } from "../stores/useIslandStore";
import { useNotificationStore } from "../stores/useNotificationStore";
import type { DockMode } from "../types/island";

const SIMULATED_EVENT_TEMPLATES: Record<
  EventPriority,
  { title: string; subtitle: string; dedupeKey: string }
> = {
  CRITICAL: {
    title: "Simulated Critical Alert",
    subtitle: "Requires explicit dismissal or expiration",
    dedupeKey: "sim-critical",
  },
  HIGH: {
    title: "Simulated Priority Update",
    subtitle: "High-priority event interrupts lower activity",
    dedupeKey: "sim-high",
  },
  NORMAL: {
    title: "Simulated Activity Notice",
    subtitle: "Standard contextual status update",
    dedupeKey: "sim-normal",
  },
  LOW: {
    title: "Simulated Routine Tick",
    subtitle: "Low-priority background update",
    dedupeKey: "sim-low",
  },
};

export function App() {
  const visible = useIslandStore((state) => state.visible);
  const manuallyClosed = useIslandStore((state) => state.manuallyClosed);
  const machineState = useIslandStore((state) => state.currentState);
  const dockMode = useIslandStore((state) => state.dockMode);
  const dimensions = useIslandStore((state) => state.dimensions);
  const activeEvent = useEventStore((state) => state.activeEvent);
  const queuedCount = useEventStore((state) => state.queue.length);
  const activeViewId = useExpandedViewStore((state) => state.activeViewId);
  const viewDirection = useExpandedViewStore((state) => state.direction);
  const reducedMotion = useReducedMotionPreference();

  useEffect(() => {
    void interactionEngine.initialize();

    const unsubscribeVisibility = subscribeToVisibilityChanges((payload) => {
      interactionEngine.syncFromNativeVisibility(
        payload.visible,
        payload.always_on_top,
        payload.dock_mode,
        payload.manually_closed,
      );
    });

    const unsubscribeShortcut = subscribeToGlobalShortcut(() => {
      void interactionEngine.toggleIsland("global_shortcut");
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        const current = useIslandStore.getState().currentState;
        if (current === "EXPANDED") {
          event.preventDefault();
          void interactionEngine.collapseIsland("user_escape");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      unsubscribeVisibility();
      unsubscribeShortcut();
       window.removeEventListener("keydown", onKeyDown);
      interactionEngine.dispose();
    };
  }, []);

  const time = useClock(visible);
  const activity = useSimulatedActivity(visible);
  useMediaSync(visible);
  useSystemSync();
  useNotificationSync(visible);
  useAudioSync();
  useAiUsageSync();
  useClipboardSync();
  useSettingsSync();
  useUpdaterSync();

  const handleExpand = useCallback(() => {
    void interactionEngine.expandIsland("user_expand");
  }, []);

  const handleCollapse = useCallback(() => {
    void interactionEngine.collapseIsland("user_collapse");
  }, []);

  const handleClose = useCallback(() => {
    void interactionEngine.closeIsland("user_close");
  }, []);

  const handleTogglePin = useCallback(() => {
    const current = useIslandStore.getState().currentState;
    if (current === "PINNED") {
      void interactionEngine.unpinIsland("user_unpin");
    } else {
      void interactionEngine.pinIsland("user_pin");
    }
  }, []);

  const handleDismissEvent = useCallback(() => {
    interactionEngine.dismissCurrentEvent("user_hide");
  }, []);

  const handleSimulateEvent = useCallback((priority: EventPriority) => {
    const template = SIMULATED_EVENT_TEMPLATES[priority];
    useNotificationStore.getState().receiveNotification({
      app_name: "VORTEX",
      title: template.title,
      body: template.subtitle,
      priority,
      source: "VORTEX_INTERNAL",
      dispatchToIsland: false,
    });
    void interactionEngine.dispatchIslandEvent({
      priority,
      dedupeKey: template.dedupeKey,
      title: template.title,
      subtitle: template.subtitle,
      category: priority === "CRITICAL" ? "alert" : "activity",
    });
  }, []);

  const handleSelectView = useCallback((viewId: ExpandedViewId) => {
    void interactionEngine.setExpandedView(viewId);
  }, []);

  const handleNextView = useCallback(() => {
    void interactionEngine.nextExpandedView();
  }, []);

  const handlePrevView = useCallback(() => {
    void interactionEngine.prevExpandedView();
  }, []);

  const handleWakeFromBump = useCallback(() => {
    void interactionEngine.wakeFromBump();
  }, []);

  const handleDragMove = useCallback(
    (startDockMode: DockMode, deltaY: number, nextX: number, nextY: number) => {
      void interactionEngine.handleDragMove(startDockMode, deltaY, nextX, nextY);
    },
    [],
  );

  const handleHoverChange = useCallback((hovered: boolean) => {
    interactionEngine.setHovered(hovered);
  }, []);

  const handleFocusChange = useCallback((interacting: boolean) => {
    interactionEngine.setInteracting(interacting);
  }, []);

  return (
    <IslandContainer
      visible={visible}
      manuallyClosed={manuallyClosed}
      machineState={machineState}
      dockMode={dockMode}
      dimensions={dimensions}
      reducedMotion={reducedMotion}
      onHoverChange={handleHoverChange}
      onFocusChange={handleFocusChange}
      onWakeFromBump={handleWakeFromBump}
    >
      {machineState === "EXPANDED" ? (
        <ExpandedView
          time={time}
          machineState={machineState}
          dockMode={dockMode}
          activeViewId={activeViewId}
          viewDirection={viewDirection}
          activeEvent={activeEvent}
          queuedCount={queuedCount}
          reducedMotion={reducedMotion}
          onTogglePin={handleTogglePin}
          onCollapse={handleCollapse}
          onClose={handleClose}
          onDismissEvent={handleDismissEvent}
          onSimulateEvent={handleSimulateEvent}
          onSelectView={handleSelectView}
          onNextView={handleNextView}
          onPrevView={handlePrevView}
          onDragMove={handleDragMove}
        />
      ) : (
        <CompactView
          time={time}
          activity={activity}
          active={visible}
          isPinned={machineState === "PINNED"}
          dockMode={dockMode}
          activeEvent={activeEvent}
          onExpand={handleExpand}
          onTogglePin={handleTogglePin}
          onDragMove={handleDragMove}
        />
      )}
    </IslandContainer>
  );
}

export default App;
