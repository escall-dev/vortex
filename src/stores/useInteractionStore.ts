import { create } from "zustand";
import type { EventHidePolicy } from "../features/island/events/eventTypes";

interface InteractionStoreState {
  isHovered: boolean;
  isInteracting: boolean;
  /** Explicit user override; null defers to OS prefers-reduced-motion */
  reducedMotionOverride: boolean | null;
  systemReducedMotion: boolean;
  /** Default compact visibility auto-dismiss duration (null = stay visible when idle) */
  compactAutoDismissMs: number | null;
  hidePolicy: EventHidePolicy;

  _setHovered: (isHovered: boolean) => void;
  _setInteracting: (isInteracting: boolean) => void;
  _setReducedMotionOverride: (override: boolean | null) => void;
  _setSystemReducedMotion: (reduced: boolean) => void;
  _setCompactAutoDismissMs: (ms: number | null) => void;
  _setHidePolicy: (policy: EventHidePolicy) => void;
  _reset: () => void;
}

export const useInteractionStore = create<InteractionStoreState>((set) => ({
  isHovered: false,
  isInteracting: false,
  reducedMotionOverride: null,
  systemReducedMotion: false,
  compactAutoDismissMs: null,
  hidePolicy: "preserve_critical",

  _setHovered: (isHovered) => set({ isHovered }),
  _setInteracting: (isInteracting) => set({ isInteracting }),
  _setReducedMotionOverride: (reducedMotionOverride) => set({ reducedMotionOverride }),
  _setSystemReducedMotion: (systemReducedMotion) => set({ systemReducedMotion }),
  _setCompactAutoDismissMs: (compactAutoDismissMs) => set({ compactAutoDismissMs }),
  _setHidePolicy: (hidePolicy) => set({ hidePolicy }),
  _reset: () =>
    set({
      isHovered: false,
      isInteracting: false,
      reducedMotionOverride: null,
      systemReducedMotion: false,
      compactAutoDismissMs: null,
      hidePolicy: "preserve_critical",
    }),
}));

export function selectEffectiveReducedMotion(state: InteractionStoreState): boolean {
  return state.reducedMotionOverride ?? state.systemReducedMotion;
}
