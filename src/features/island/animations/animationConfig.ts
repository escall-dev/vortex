export const ANIMATION_TIMINGS = {
  appearMs: 180,
  dismissMs: 160,
  resizeMs: 240,
} as const;

/** Apple / macOS Dynamic Island spring curve: fluid, responsive, organic settle */
export const SPRING_TRANSITION = {
  type: "spring" as const,
  stiffness: 350,
  damping: 30,
  mass: 0.85,
};

export const EASE_TRANSITION = {
  duration: 0.18,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const REDUCED_MOTION_TRANSITION = {
  duration: 0.01,
};

export function getIslandTransition(reducedMotion: boolean) {
  return reducedMotion ? REDUCED_MOTION_TRANSITION : SPRING_TRANSITION;
}

export function getFadeTransition(reducedMotion: boolean) {
  return reducedMotion ? REDUCED_MOTION_TRANSITION : EASE_TRANSITION;
}
