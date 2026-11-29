export type IslandPresentationState =
  | "HIDDEN"
  | "APPEARING"
  | "COMPACT"
  | "EXPANDED"
  | "PINNED"
  | "DISMISSING";

export type IslandDestinationState = "COMPACT" | "EXPANDED" | "PINNED";

export type TransitionReason =
  | "init"
  | "user_show"
  | "user_hide"
  | "user_close"
  | "user_expand"
  | "user_collapse"
  | "user_pin"
  | "user_unpin"
  | "user_escape"
  | "global_shortcut"
  | "event_dispatch"
  | "event_interrupt"
  | "auto_dismiss"
  | "animation_complete"
  | "native_sync"
  | "native_recovery";

export interface StateMachineSnapshot {
  currentState: IslandPresentationState;
  previousState: IslandPresentationState | null;
  targetState: IslandDestinationState | null;
  transitionReason: TransitionReason;
  transitionTimestamp: number;
}

export interface TransitionResult {
  ok: boolean;
  snapshot: StateMachineSnapshot;
  error?: string;
}

export const ALLOWED_TRANSITIONS: Record<
  IslandPresentationState,
  readonly IslandPresentationState[]
> = {
  HIDDEN: ["APPEARING"],
  APPEARING: ["COMPACT", "EXPANDED", "PINNED", "DISMISSING"],
  COMPACT: ["EXPANDED", "PINNED", "DISMISSING"],
  EXPANDED: ["COMPACT", "PINNED", "DISMISSING"],
  PINNED: ["COMPACT", "EXPANDED", "DISMISSING"],
  DISMISSING: ["HIDDEN", "APPEARING", "PINNED"],
};

export function createInitialMachineSnapshot(
  initialState: IslandPresentationState = "COMPACT",
  now = Date.now(),
): StateMachineSnapshot {
  return {
    currentState: initialState,
    previousState: null,
    targetState: null,
    transitionReason: "init",
    transitionTimestamp: now,
  };
}

export function canTransition(
  from: IslandPresentationState,
  to: IslandPresentationState,
): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function transitionIslandState(
  snapshot: StateMachineSnapshot,
  nextState: IslandPresentationState,
  reason: TransitionReason,
  options?: {
    targetState?: IslandDestinationState | null;
    now?: number;
  },
): TransitionResult {
  if (!canTransition(snapshot.currentState, nextState)) {
    return {
      ok: false,
      snapshot,
      error: `Invalid island transition: ${snapshot.currentState} -> ${nextState} (reason: ${reason})`,
    };
  }

  const now = options?.now ?? Date.now();
  const targetState =
    nextState === "APPEARING"
      ? (options?.targetState ?? "COMPACT")
      : null;

  return {
    ok: true,
    snapshot: {
      currentState: nextState,
      previousState: snapshot.currentState,
      targetState,
      transitionReason: reason,
      transitionTimestamp: now,
    },
  };
}

export function isVisibleState(state: IslandPresentationState): boolean {
  return state !== "HIDDEN";
}

export function isExpandedDimensionsState(state: IslandPresentationState): boolean {
  return state === "EXPANDED";
}
