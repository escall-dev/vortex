import { windowService } from "../../../services/native/windowService";
import { useEventStore } from "../../../stores/useEventStore";
import { useExpandedViewStore } from "../../../stores/useExpandedViewStore";
import {
  selectEffectiveReducedMotion,
  useInteractionStore,
} from "../../../stores/useInteractionStore";
import {
  BUMP_DIMENSIONS,
  COMPACT_DIMENSIONS,
  useIslandStore,
  type IslandDimensions,
} from "../../../stores/useIslandStore";
import { useAiUsageStore } from "../../../stores/useAiUsageStore";
import { useAudioStore } from "../../../stores/useAudioStore";
import { useClipboardStore } from "../../../stores/useClipboardStore";
import { useSettingsStore } from "../../../stores/useSettingsStore";
import { useUpdaterStore } from "../../../stores/useUpdaterStore";
import { useWidgetsStore } from "../../../stores/useWidgetsStore";
import { useMediaStore } from "../../../stores/useMediaStore";
import { useNotificationStore } from "../../../stores/useNotificationStore";
import type { DockMode } from "../../../types/island";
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

export const DETACH_DRAG_THRESHOLD_PX = 28;
export const SNAP_TOP_THRESHOLD_PX = 18;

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
  if (state === "HIDDEN") return BUMP_DIMENSIONS;
  return state === "EXPANDED" ? activeExpandedDimensions() : COMPACT_DIMENSIONS;
}

class IslandInteractionEngine {
  private readonly controller = new TransitionController();
  private pendingCloseToTray = false;

  private isReducedMotion(): boolean {
    return selectEffectiveReducedMotion(useInteractionStore.getState());
  }

  private refreshAutoDismissTimer(): void {
    this.controller.clearAutoDismiss();

    const island = useIslandStore.getState();
    const interaction = useInteractionStore.getState();
    const events = useEventStore.getState();

    if (island.currentState === "PINNED") return;
    if (island.currentState === "HIDDEN" || island.currentState === "DISMISSING") return;

    if (
      island.currentState === "EXPANDED" &&
      (interaction.isHovered || interaction.isInteracting)
    ) {
      return;
    }

    if (events.activeEvent && typeof events.activeEvent.autoDismissMs === "number") {
      const delay = events.activeEvent.autoDismissMs;
      this.controller.scheduleAutoDismiss(delay, () => {
        this.dismissCurrentEvent("auto_dismiss");
      });
      return;
    }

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
    this.controller.clearNativeShrink();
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

  /**
   * Shrinks the native window after the Motion spring contraction completes so
   * the collapsing animation is never clipped by an early window resize.
   */
  private scheduleNativeDimensionShrink(target: IslandDimensions): void {
    const delay = this.isReducedMotion() ? 0 : ANIMATION_TIMINGS.resizeMs;
    this.controller.scheduleNativeShrink(delay, () => {
      void this.syncNativeDimensions(target);
    });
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
      const state = useIslandStore.getState();
      // Never clobber an explicit transition that already occurred while getIslandStatus() was in flight.
      if (state.transitionReason !== "init") {
        useIslandStore.setState({ initialized: true, alwaysOnTop: status.always_on_top });
        return;
      }

      const current = state.currentState;
      const preserveVisible =
        status.visible && current !== "HIDDEN" && current !== "DISMISSING";
      const nextState: IslandPresentationState = preserveVisible
        ? current
        : status.visible
          ? "COMPACT"
          : "HIDDEN";

      useIslandStore.getState()._setNativeStatus({
        ...status,
        dock_mode: preserveVisible
          ? useIslandStore.getState().dockMode
          : status.dock_mode ?? (status.visible ? "NOTCH" : "BUMP"),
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

    this.controller.clearDismissal();
    this.pendingCloseToTray = false;

    const prevSnapshot = currentSnapshot();
    const prevDockMode = useIslandStore.getState().dockMode;
    const prevDims = useIslandStore.getState().dimensions;
    const prevManuallyClosed = useIslandStore.getState().manuallyClosed;

    const targetDims = dimensionsForState(destination);
    const resized = await this.syncNativeDimensions(targetDims);
    if (!resized) return false;

    if (!this.applyTransition("APPEARING", reason, destination)) {
      return false;
    }

    useIslandStore.getState()._setManuallyClosed(false);
    if (prevDockMode === "BUMP") {
      useIslandStore.getState()._setDockMode("NOTCH", null);
    }

    try {
      await windowService.showIsland();
    } catch (err) {
      useIslandStore
        .getState()
        ._applySnapshot(prevSnapshot, isVisibleState(prevSnapshot.currentState));
      useIslandStore.getState()._setDockMode(prevDockMode);
      useIslandStore.getState()._setManuallyClosed(prevManuallyClosed);
      useIslandStore.getState()._setDimensions(prevDims);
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

  async wakeFromBump(): Promise<boolean> {
    return this.showIsland("user_show", "COMPACT");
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

    this.pendingCloseToTray = false;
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

  async closeIsland(reason: TransitionReason = "user_close"): Promise<boolean> {
    const island = useIslandStore.getState();
    const current = island.currentState;
    if (current === "HIDDEN" && island.manuallyClosed) return true;
    if (current === "DISMISSING" && this.pendingCloseToTray) return true;

    this.controller.clearAppearance();
    this.controller.clearAutoDismiss();
    this.controller.clearDismissal();

    if (current === "HIDDEN") {
      const prevDockMode = island.dockMode;
      const prevManuallyClosed = island.manuallyClosed;
      useIslandStore.getState()._setManuallyClosed(true);
      if (prevDockMode === "BUMP") {
        useIslandStore.getState()._setDockMode("NOTCH", null);
      }
      try {
        await windowService.closeIsland();
        useIslandStore.getState()._setError(null);
        return true;
      } catch (err) {
        useIslandStore.getState()._setDockMode(prevDockMode);
        useIslandStore.getState()._setManuallyClosed(prevManuallyClosed);
        useIslandStore.getState()._setError(String(err));
        return false;
      }
    }

    this.pendingCloseToTray = true;

    if (current !== "DISMISSING" && !this.applyTransition("DISMISSING", reason)) {
      this.pendingCloseToTray = false;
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

    const closeToTray = this.pendingCloseToTray;
    this.pendingCloseToTray = false;

    const prevSnapshot = currentSnapshot();
    const prevDockMode = island.dockMode;
    const prevDims = island.dimensions;
    const prevManuallyClosed = island.manuallyClosed;

    const ok = this.applyTransition("HIDDEN", "animation_complete");
    if (!ok) return false;

    if (closeToTray) {
      useIslandStore.getState()._setManuallyClosed(true);
      if (prevDockMode === "BUMP") {
        useIslandStore.getState()._setDockMode("NOTCH", null);
      }
    } else {
      // Transition to 120x8 BUMP mode flush at y = 0
      useIslandStore.getState()._setManuallyClosed(false);
      useIslandStore.getState()._setDockMode("BUMP", null);
      useIslandStore.getState()._setDimensions(BUMP_DIMENSIONS);
    }

    try {
      if (closeToTray) {
        await windowService.closeIsland();
      } else {
        await windowService.hideIsland();
      }
    } catch (err) {
      useIslandStore
        .getState()
        ._applySnapshot(prevSnapshot, isVisibleState(prevSnapshot.currentState));
      useIslandStore.getState()._setDockMode(prevDockMode);
      useIslandStore.getState()._setManuallyClosed(prevManuallyClosed);
      useIslandStore.getState()._setDimensions(prevDims);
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

  async detachToFloating(x: number, y: number): Promise<boolean> {
    const safeY = Math.max(SNAP_TOP_THRESHOLD_PX + 1, Math.round(y));
    const safeX = Math.round(x);
    try {
      await windowService.moveIsland(safeX, safeY);
      useIslandStore.getState()._setDockMode("FLOATING", { x: safeX, y: safeY });
      useIslandStore.getState()._setError(null);
      return true;
    } catch (err) {
      useIslandStore.getState()._setError(String(err));
      return false;
    }
  }

  async snapToNotch(x?: number): Promise<boolean> {
    try {
      await windowService.setDockMode("NOTCH", x !== undefined ? Math.round(x) : undefined);
      useIslandStore.getState()._setDockMode("NOTCH", null);
      useIslandStore.getState()._setError(null);
      return true;
    } catch (err) {
      useIslandStore.getState()._setError(String(err));
      return false;
    }
  }

  async handleDragMove(
    startDockMode: DockMode,
    deltaY: number,
    nextX: number,
    nextY: number,
  ): Promise<DockMode> {
    const currentDock = useIslandStore.getState().dockMode;

    if (currentDock === "NOTCH" || startDockMode === "NOTCH") {
      if (currentDock === "NOTCH" && deltaY > DETACH_DRAG_THRESHOLD_PX) {
        await this.detachToFloating(nextX, Math.max(DETACH_DRAG_THRESHOLD_PX + 1, nextY));
        return useIslandStore.getState().dockMode;
      }
      if (currentDock === "NOTCH") {
        // Allow smooth side-to-side positioning along y = 0 while docked in NOTCH mode
        await this.snapToNotch(nextX);
        return "NOTCH";
      }
    }

    // Currently FLOATING: snap back to NOTCH at current horizontal X when dragged within 18px of top edge
    if (nextY <= SNAP_TOP_THRESHOLD_PX) {
      await this.snapToNotch(nextX);
      return useIslandStore.getState().dockMode;
    }

    await this.detachToFloating(nextX, nextY);
    return useIslandStore.getState().dockMode;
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
      const prevDims = useIslandStore.getState().dimensions;
      const targetDims = getDimensionsForView(viewId);
      const isShrinking =
        targetDims.width < prevDims.width || targetDims.height < prevDims.height;

      if (isShrinking && !this.isReducedMotion()) {
        useIslandStore.getState()._setDimensions(targetDims);
        this.controller.scheduleNativeShrink(ANIMATION_TIMINGS.resizeMs, () => {
          void windowService.resizeIsland(targetDims.width, targetDims.height);
        });
      } else {
        const resized = await this.syncNativeDimensions(targetDims);
        if (!resized) return false;
      }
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

    this.scheduleNativeDimensionShrink(COMPACT_DIMENSIONS);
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

    this.scheduleNativeDimensionShrink(COMPACT_DIMENSIONS);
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

    const { currentState: islandState, manuallyClosed } = useIslandStore.getState();

    if (
      islandState === "DISMISSING" &&
      !this.pendingCloseToTray &&
      (result.event.priority === "CRITICAL" || result.event.priority === "HIGH")
    ) {
      await this.showIsland("event_interrupt", "COMPACT");
    } else if (islandState === "HIDDEN" && !manuallyClosed && result.event.wakeIfHidden) {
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

  syncFromNativeVisibility(
    visible: boolean,
    alwaysOnTop: boolean,
    dockMode?: DockMode,
    manuallyClosed?: boolean,
  ): void {
    const island = useIslandStore.getState();
    useIslandStore.setState({ alwaysOnTop });

    if (visible && island.currentState === "HIDDEN") {
      this.controller.clearDismissal();
      this.pendingCloseToTray = false;
      useIslandStore.getState()._setManuallyClosed(false);
      useIslandStore.getState()._setDockMode(dockMode ?? "NOTCH");
      useIslandStore.getState()._setDimensions(COMPACT_DIMENSIONS);
      if (this.applyTransition("APPEARING", "native_sync", "COMPACT")) {
        const delay = this.isReducedMotion() ? 0 : ANIMATION_TIMINGS.appearMs;
        this.controller.scheduleAppearance(delay, () => {
          this.completeAppearance();
        });
      }
    } else if (!visible && (island.currentState !== "HIDDEN" || (manuallyClosed !== undefined && island.manuallyClosed !== manuallyClosed))) {
      this.controller.clearAll();
      this.pendingCloseToTray = false;
      const isClosedToTray = Boolean(manuallyClosed);
      useIslandStore.getState()._setManuallyClosed(isClosedToTray);
      if (isClosedToTray) {
        useIslandStore.getState()._setDockMode(dockMode === "BUMP" ? "NOTCH" : (dockMode ?? "NOTCH"), null);
      } else {
        useIslandStore.getState()._setDockMode(dockMode ?? "BUMP", null);
        useIslandStore.getState()._setDimensions(BUMP_DIMENSIONS);
      }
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

  resetForTest(
    initialState: IslandPresentationState = "COMPACT",
    initialDockMode?: DockMode,
  ): void {
    this.controller.clearAll();
    this.pendingCloseToTray = false;
    useExpandedViewStore.getState()._reset();
    useWidgetsStore.getState()._reset();
    useMediaStore.getState()._reset();
    useNotificationStore.getState()._reset();
    useAudioStore.getState()._reset();
    useAiUsageStore.getState()._reset();
    useClipboardStore.getState()._reset();
    useSettingsStore.getState()._reset();
    useUpdaterStore.getState()._reset();
    const resolvedDock: DockMode =
      initialDockMode ?? (initialState === "HIDDEN" ? "BUMP" : "NOTCH");
    const snap = createInitialMachineSnapshot(initialState);
    useIslandStore.getState()._applySnapshot(snap, isVisibleState(initialState));
    useIslandStore.getState()._setManuallyClosed(false);
    useIslandStore.getState()._setDockMode(resolvedDock, null);
    useIslandStore.getState()._setDimensions(dimensionsForState(initialState));
    useIslandStore.getState()._setError(null);
    useEventStore.getState()._reset();
    useInteractionStore.getState()._reset();
  }
}

export const interactionEngine = new IslandInteractionEngine();
