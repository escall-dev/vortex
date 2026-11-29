import type { Variants } from "motion/react";

export function createContainerVariants(reducedMotion: boolean): Variants {
  if (reducedMotion) {
    return {
      HIDDEN: { opacity: 0 },
      APPEARING: { opacity: 1 },
      COMPACT: { opacity: 1 },
      EXPANDED: { opacity: 1 },
      PINNED: { opacity: 1 },
      DISMISSING: { opacity: 0 },
    };
  }

  return {
    HIDDEN: { opacity: 0, scale: 0.94, y: -8 },
    APPEARING: { opacity: 1, scale: 1, y: 0 },
    COMPACT: { opacity: 1, scale: 1, y: 0 },
    EXPANDED: { opacity: 1, scale: 1, y: 0 },
    PINNED: { opacity: 1, scale: 1, y: 0 },
    DISMISSING: { opacity: 0, scale: 0.95, y: -6 },
  };
}

export function createContentVariants(reducedMotion: boolean): Variants {
  if (reducedMotion) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: 4 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -4 },
  };
}
