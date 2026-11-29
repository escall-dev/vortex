import { motion } from "motion/react";
import type { ReactNode } from "react";
import { getIslandTransition } from "../../features/island/animations/animationConfig";
import { createContainerVariants } from "../../features/island/animations/transitionVariants";
import type { IslandPresentationState } from "../../features/island/engine/islandStateMachine";
import {
  COMPACT_DIMENSIONS,
  type IslandDimensions,
} from "../../stores/useIslandStore";

interface IslandContainerProps {
  visible: boolean;
  machineState?: IslandPresentationState;
  dimensions?: IslandDimensions;
  reducedMotion?: boolean;
  onHoverChange?: (hovered: boolean) => void;
  onFocusChange?: (interacting: boolean) => void;
  children: ReactNode;
}

export function IslandContainer({
  visible,
  machineState = visible ? "COMPACT" : "HIDDEN",
  dimensions = COMPACT_DIMENSIONS,
  reducedMotion = false,
  onHoverChange,
  onFocusChange,
  children,
}: IslandContainerProps) {
  const isExpanded = machineState === "EXPANDED";
  const isPinned = machineState === "PINNED";
  const variants = createContainerVariants(reducedMotion);
  const transition = getIslandTransition(reducedMotion);

  const width = isExpanded ? dimensions.width : COMPACT_DIMENSIONS.width;
  const height = isExpanded ? dimensions.height : COMPACT_DIMENSIONS.height;

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-transparent">
      <motion.section
        layout={!reducedMotion}
        aria-label="VORTEX Dynamic Island"
        data-island-state={machineState}
        data-reduced-motion={reducedMotion ? "true" : "false"}
        data-island-height={height}
        variants={variants}
        initial="HIDDEN"
        animate={machineState}
        transition={transition}
        style={{ width, height }}
        onMouseEnter={() => onHoverChange?.(true)}
        onMouseLeave={() => onHoverChange?.(false)}
        onFocusCapture={() => onFocusChange?.(true)}
        onBlurCapture={() => onFocusChange?.(false)}
        className={`relative select-none overflow-hidden border bg-[#07090e]/95 text-slate-100 backdrop-blur-xl transition-[border-color,box-shadow,border-radius] duration-200 ${
          isExpanded ? "rounded-[26px]" : "rounded-[32px]"
        } ${
          isPinned
            ? "border-cyan-400/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_0_24px_rgba(34,211,238,0.22)]"
            : "border-blue-400/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_20px_rgba(34,211,238,0.14)]"
        }`}
      >
        {/* Subtle top-edge electric cyan/blue rim accent */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-10 top-0 h-[1px] bg-gradient-to-r from-transparent to-transparent ${
            isPinned ? "via-cyan-300/85" : "via-cyan-400/60"
          }`}
        />
        {children}
      </motion.section>
    </div>
  );
}
