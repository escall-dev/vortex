import { windowService } from "../../../services/native/windowService";
import { useEventStore } from "../../../stores/useEventStore";
import { useExpandedViewStore } from "../../../stores/useExpandedViewStore";
import {
  selectEffectiveReducedMotion,
  useInteractionStore,
} from "../../../stores/useInteractionStore";
import {
  COMPACT_DIMENSIONS,
  useIslandStore,
  type IslandDimensions,
} from "../../../stores/useIslandStore";
import { useWidgetsStore } from "../../../stores/useWidgetsStore";
import { ANIMATION_TIMINGS } from "../animations/animationConfig";
import {
  applyHidePolicyToCoordinator,
  dismissActiveFromCoordinator,
  dispatchEventToCoordinator,
  promoteNextQueuedEvent,
} from "../events/eventCoordinator";
import type { EventHidePolicy, IslandEventInput } from "../events/eventTypes";
import {
  EXPANDED_VIEWS,
  getDimensionsForView,
  getNextExpandedViewId,
  getPrevExpandedViewId,
  type ExpandedViewId,
} from "../views/viewRegistry";
import {
  createInitialMachineSnapshot,
  isVisibleState,
  transitionIslandState,
  type IslandDestinationState,
  type IslandPresentationState,
  type StateMachineSnapshot,
  type TransitionReason,
} from "./islandStateMachine";
import { TransitionController } from "./transitionController";

function currentSnapshot(): StateMachineSnapshot {
  const s = useIslandStore.getState();
  return {
    currentState: s.currentState,
    previousState: s.previousState,
    targetState: s.targetState,
    transitionReason: s.transitionReason,
    transitionTimestamp: s.transitionTimestamp,
  };
}

function activeExpandedDimensions(): IslandDimensions {
  const activeViewId = useExpandedViewStore.getState().activeViewId;
  return getDimensionsForView(activeViewId);
}

function dimensionsForState(state: IslandPresentationState): IslandDimensions {
  return state === "EXPANDED" ? activeExpandedDimensions() : COMPACT_DIMENSIONS;
}

class IslandInteractionEngine {
  private readonly controller = new TransitionController();

  private isReducedMotion(): boolean {
    return selectEffectiveReducedMotion(useInteractionStore.getState());
  }

  private refreshAutoDismissTimer(): void {
    this.controller.clearAutoDismiss();

    const island = useIslandStore.getState();
    const interaction = useInteractionStore.getState();
    const events = useEventStore.getState();

    // Pinned state completely disables automatic dismissal
    if (island.currentState === "PINNED") return;
    if (island.currentState === "HIDDEN" || island.currentState === "DISMISSING") return;

    // Never auto-collapse or auto-dismiss while user is actively interacting or hovering in EXPANDED
    if (
      island.currentState === "EXPANDED" &&
      (interaction.isHovered || interaction.isInteracting)
    ) {
      return;
    }

    // Active event auto-dismissal (CRITICAL events have undefined autoDismissMs -> never auto-dismissed)
    if (events.activeEvent && typeof events.activeEvent.autoDismissMs === "number") {
      const delay = events.activeEvent.autoDismissMs;
      this.controller.scheduleAutoDismiss(delay, () => {
        this.dismissCurrentEvent("auto_dismiss");
      });
      return;
    }

    // Optional compact visibility policy auto-dismissal
    if (
      island.currentState === "COMPACT" &&
      !interaction.isHovered &&
      typeof interaction.compactAutoDismissMs === "number"
    ) {
      this.controller.scheduleAutoDismiss(interaction.compactAutoDismissMs, () => {
        void this.hideIsland("auto_dismiss");
      });
    }
  }

  private async syncNativeDimensions(target: IslandDimensions): Promise<boolean> {
    const current = useIslandStore.getState().dimensions;
    if (current.width === target.width && current.height === target.height) {
      return true;
    }
    try {
      const status = await windowService.resizeIsland(target.width, target.height);
      useIslandStore.getState()._setDimensions({
        width: status.width,
        height: status.height,
      });
      useIslandStore.getState()._setError(null);
      return true;
    } catch (err) {
      useIslandStore.getState()._setError(String(err));
      return false;
    }
  }

  private applyTransition(
    nextState: IslandPresentationState,
    reason: TransitionReason,
    targetState?: IslandDestinationState | null,
  ): boolean {
    const res = transitionIslandState(currentSnapshot(), nextState, reason, {
      targetState,
    });
    if (!res.ok) {
      useIslandStore.getState()._setError(res.error ?? "Invalid transition");
      return false;
    }

    useIslandStore.getState()._applySnapshot(res.snapshot, isVisibleState(nextState));
    useIslandStore.getState()._setError(null);
    return true;
  }

  async initialize(): Promise<void> {
    try {
      const status = await windowService.getIslandStatus();
      const current = useIslandStore.getState().currentState;
      const preserveVisible = status.visible && current !== "HIDDEN" && current !== "DISMISSING";
      const nextState: IslandPresentationState = preserveVisible
        ? current
        : status.visible
          ? "COMPACT"
          : "HIDDEN";

      useIslandStore.getState()._setNativeStatus({
        ...status,
        width: preserveVisible ? dimensionsForState(nextState).width : status.width,
        height: preserveVisible ? dimensionsForState(nextState).height : status.height,
      });

      if (!preserveVisible) {
        const snap = createInitialMachineSnapshot(nextState);
        useIslandStore.getState()._applySnapshot(snap, status.visible);
      }
      this.refreshAutoDismissTimer();
    } catch (err) {
      useIslandStore.getState()._setError(String(err));
    }
  }

  async showIsland(
    reason: TransitionReason = "user_show",
    destination: IslandDestinationState = "COMPACT",
  ): Promise<boolean> {
    const current = useIslandStore.getState().currentState;

    if (current === "COMPACT" || current === "EXPANDED" || current === "PINNED") {
      if (destination === "EXPANDED" && current !== "EXPANDED") {
        return this.expandIsland(reason);
      }
      if (destination === "PINNED" && current !== "PINNED") {
        return this.pinIsland(reason);
      }
      return true;
    }

    // Interrupt pending dismissal if currently dismissing
    this.controller.clearDismissal();

    const prevSnapshot = currentSnapshot();
    const targetDims = dimensionsForState(destination);
    const resized = await this.syncNativeDimensions(targetDims);
    if (!resized) return false;

    if (!this.applyTransition("APPEARING", reason, destination)) {
      return false;
    }

    try {
      await windowService.showIsland();
    } catch (err) {
      useIslandStore
        .getState()
        ._applySnapshot(prevSnapshot, isVisibleState(prevSnapshot.currentState));
      useIslandStore.getState()._setError(String(err));
      return false;
    }

    const promoted = promoteNextQueuedEvent(useEventStore.getState());
    useEventStore.getState()._applyCoordinatorState(promoted);

    const delay = this.isReducedMotion() ? 0 : ANIMATION_TIMINGS.appearMs;
    this.controller.scheduleAppearance(delay, () => {
      this.completeAppearance();
    });

    return true;
  }

  completeAppearance(): boolean {
    const island = useIslandStore.getState();
    if (island.currentState !== "APPEARING") return false;

    const destination = island.targetState ?? "COMPACT";
    const ok = this.applyTransition(destination, "animation_complete");
    if (ok) {
      this.refreshAutoDismissTimer();
    }
    return ok;
  }

  async hideIsland(reason: TransitionReason = "user_hide"): Promise<boolean> {
    const current = useIslandStore.getState().currentState;
    if (current === "HIDDEN" || current === "DISMISSING") return true;

    if (current === "PINNED" && reason === "auto_dismiss") {
      return false;
    }

    this.controller.clearAppearance();
    this.controller.clearAutoDismiss();

    if (!this.applyTransition("DISMISSING", reason)) {
      return false;
    }

    const delay = this.isReducedMotion() ? 0 : ANIMATION_TIMINGS.dismissMs;
    this.controller.scheduleDismissal(delay, () => {
      void this.completeDismissal();
    });

    return true;
  }

  async completeDismissal(): Promise<boolean> {
    const island = useIslandStore.getState();
    if (island.currentState !== "DISMISSING") return false;

    const prevSnapshot = currentSnapshot();
    const ok = this.applyTransition("HIDDEN", "animation_complete");
    if (!ok) return false;

    await this.syncNativeDimensions(COMPACT_DIMENSIONS);

    try {
      await windowService.hideIsland();
    } catch (err) {
      useIslandStore
        .getState()
        ._applySnapshot(prevSnapshot, isVisibleState(prevSnapshot.currentState));
      useIslandStore.getState()._setError(String(err));
      return false;
    }

    const hidePolicy = useInteractionStore.getState().hidePolicy;
    const nextEvents = applyHidePolicyToCoordinator(
      useEventStore.getState(),
      hidePolicy,
    );
    useEventStore.getState()._applyCoordinatorState(nextEvents);
    useInteractionStore.getState()._setHovered(false);
    useInteractionStore.getState()._setInteracting(false);

    return true;
  }

  async expandIsland(reason: TransitionReason = "user_expand"): Promise<boolean> {
    const current = useIslandStore.getState().currentState;
    if (current === "EXPANDED") return true;

    if (current === "HIDDEN" || current === "DISMISSING") {
      return this.showIsland(reason, "EXPANDED");
    }

    const resized = await this.syncNativeDimensions(activeExpandedDimensions());
    if (!resized) return false;

    const ok = this.applyTransition("EXPANDED", reason);
    if (ok) {
      this.refreshAutoDismissTimer();
    }
    return ok;
  }

  async setExpandedView(viewId: ExpandedViewId, explicitDirection?: 1 | -1): Promise<boolean> {
    const currentId = useExpandedViewStore.getState().activeViewId;
    if (currentId === viewId) return true;

    const currentIndex = EXPANDED_VIEWS.findIndex((v) => v.id === currentId);
    const nextIndex = EXPANDED_VIEWS.findIndex((v) => v.id === viewId);
    const direction: 1 | -1 =
      explicitDirection ?? (nextIndex >= currentIndex ? 1 : -1);

    useExpandedViewStore.getState()._setActiveView(viewId, direction);

    if (useIslandStore.getState().currentState === "EXPANDED") {
      const targetDims = getDimensionsForView(viewId);
      const resized = await this.syncNativeDimensions(targetDims);
      if (!resized) return false;
    }

    return true;
  }

  async nextExpandedView(): Promise<boolean> {
    const nextId = getNextExpandedViewId(useExpandedViewStore.getState().activeViewId);
    return this.setExpandedView(nextId, 1);
  }

  async prevExpandedView(): Promise<boolean> {
    const prevId = getPrevExpandedViewId(useExpandedViewStore.getState().activeViewId);
    return this.setExpandedView(prevId, -1);
  }

  async collapseIsland(reason: TransitionReason = "user_collapse"): Promise<boolean> {
    const current = useIslandStore.getState().currentState;
    if (current === "COMPACT") return true;
    if (current !== "EXPANDED" && current !== "PINNED") return false;

    const ok = this.applyTransition("COMPACT", reason);
    if (!ok) return false;

    await this.syncNativeDimensions(COMPACT_DIMENSIONS);
    useInteractionStore.getState()._setInteracting(false);
    this.refreshAutoDismissTimer();
    return true;
  }

  async pinIsland(reason: TransitionReason = "user_pin"): Promise<boolean> {
    const current = useIslandStore.getState().currentState;
    if (current === "PINNED") return true;

    if (current === "HIDDEN") {
      return this.showIsland(reason, "PINNED");
    }

    this.controller.clearDismissal();
    this.controller.clearAutoDismiss();

    const ok = this.applyTransition("PINNED", reason);
    if (!ok) return false;

    await this.syncNativeDimensions(COMPACT_DIMENSIONS);
    return true;
  }

  async unpinIsland(reason: TransitionReason = "user_unpin"): Promise<boolean> {
    const current = useIslandStore.getState().currentState;
    if (current !== "PINNED") return false;

    const ok = this.applyTransition("COMPACT", reason);
    if (ok) {
      this.refreshAutoDismissTimer();
    }
    return ok;
  }

  async toggleIsland(reason: TransitionReason = "user_show"): Promise<boolean> {
    const current = useIslandStore.getState().currentState;
    if (current === "HIDDEN" || current === "DISMISSING") {
      return this.showIsland(reason, "COMPACT");
    }
    return this.hideIsland(reason === "global_shortcut" ? "global_shortcut" : "user_hide");
  }

  async dispatchIslandEvent(input: IslandEventInput, now = Date.now()): Promise<boolean> {
    const currentEvents = useEventStore.getState();
    const result = dispatchEventToCoordinator(
      { activeEvent: currentEvents.activeEvent, queue: currentEvents.queue },
      input,
      now,
    );

    useEventStore.getState()._applyCoordinatorState(result.state, now);

    if (!result.accepted || !result.event) {
      return false;
    }

    const islandState = useIslandStore.getState().currentState;

    if (
      islandState === "DISMISSING" &&
      (result.event.priority === "CRITICAL" || result.event.priority === "HIGH")
    ) {
      await this.showIsland("event_interrupt", "COMPACT");
    } else if (islandState === "HIDDEN" && result.event.wakeIfHidden) {
      await this.showIsland("event_dispatch", "COMPACT");
    } else {
      this.refreshAutoDismissTimer();
    }

    return true;
  }

  dismissCurrentEvent(_reason: TransitionReason = "auto_dismiss", now = Date.now()): void {
    const currentEvents = useEventStore.getState();
    const nextState = dismissActiveFromCoordinator(
      { activeEvent: currentEvents.activeEvent, queue: currentEvents.queue },
      now,
    );
    useEventStore.getState()._applyCoordinatorState(nextState);
    this.refreshAutoDismissTimer();
  }

  syncFromNativeVisibility(visible: boolean, alwaysOnTop: boolean): void {
    const island = useIslandStore.getState();
    useIslandStore.setState({ alwaysOnTop });

    if (visible && island.currentState === "HIDDEN") {
      this.controller.clearDismissal();
      if (this.applyTransition("APPEARING", "native_sync", "COMPACT")) {
        const delay = this.isReducedMotion() ? 0 : ANIMATION_TIMINGS.appearMs;
        this.controller.scheduleAppearance(delay, () => {
          this.completeAppearance();
        });
      }
    } else if (!visible && island.currentState !== "HIDDEN") {
      this.controller.clearAll();
      const snap = createInitialMachineSnapshot("HIDDEN");
      useIslandStore.getState()._applySnapshot(
        {
          ...snap,
          previousState: island.currentState,
          transitionReason: "native_sync",
        },
        false,
      );
    }
  }

  setHovered(hovered: boolean): void {
    useInteractionStore.getState()._setHovered(hovered);
    this.refreshAutoDismissTimer();
  }

  setInteracting(interacting: boolean): void {
    useInteractionStore.getState()._setInteracting(interacting);
    this.refreshAutoDismissTimer();
  }

  setReducedMotionOverride(override: boolean | null): void {
    useInteractionStore.getState()._setReducedMotionOverride(override);
  }

  setSystemReducedMotion(reduced: boolean): void {
    useInteractionStore.getState()._setSystemReducedMotion(reduced);
  }

  setCompactAutoDismissMs(ms: number | null): void {
    useInteractionStore.getState()._setCompactAutoDismissMs(ms);
    this.refreshAutoDismissTimer();
  }

  setHidePolicy(policy: EventHidePolicy): void {
    useInteractionStore.getState()._setHidePolicy(policy);
  }

  dispose(): void {
    this.controller.clearAll();
  }

  resetForTest(initialState: IslandPresentationState = "COMPACT"): void {
    this.controller.clearAll();
    useExpandedViewStore.getState()._reset();
    useWidgetsStore.getState()._reset();
    const snap = createInitialMachineSnapshot(initialState);
    useIslandStore.getState()._applySnapshot(snap, isVisibleState(initialState));
    useIslandStore.getState()._setDimensions(dimensionsForState(initialState));
    useIslandStore.getState()._setError(null);
    useEventStore.getState()._reset();
    useInteractionStore.getState()._reset();
  }
}

export const interactionEngine = new IslandInteractionEngine();
