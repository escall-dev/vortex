import { motion } from "motion/react";
import type { ReactNode } from "react";
import { getIslandTransition } from "../../features/island/animations/animationConfig";
import type { IslandPresentationState } from "../../features/island/engine/islandStateMachine";
import {
  BUMP_DIMENSIONS,
  COMPACT_DIMENSIONS,
  type IslandDimensions,
} from "../../stores/useIslandStore";
import type { DockMode } from "../../types/island";

interface IslandContainerProps {
  visible: boolean;
  manuallyClosed?: boolean;
  machineState?: IslandPresentationState;
  dockMode?: DockMode;
  dimensions?: IslandDimensions;
  reducedMotion?: boolean;
  onHoverChange?: (hovered: boolean) => void;
  onFocusChange?: (interacting: boolean) => void;
  onWakeFromBump?: () => void;
  children: ReactNode;
}

export function IslandContainer({
  visible,
  manuallyClosed = false,
  machineState = visible ? "COMPACT" : "HIDDEN",
  dockMode = visible ? "NOTCH" : "BUMP",
  dimensions = COMPACT_DIMENSIONS,
  reducedMotion = false,
  onHoverChange,
  onFocusChange,
  onWakeFromBump,
  children,
}: IslandContainerProps) {
  if (manuallyClosed && machineState === "HIDDEN") {
    return null;
  }

  const isBump = dockMode === "BUMP" || machineState === "HIDDEN";
  const isNotch = dockMode === "NOTCH" && !isBump;
  const isExpanded = machineState === "EXPANDED";
  const isPinned = machineState === "PINNED";
  const isDismissing = machineState === "DISMISSING";

  const transition = getIslandTransition(reducedMotion);

  if (isBump) {
    return (
      <div className="flex h-screen w-screen items-start justify-center bg-transparent">
        <motion.button
          type="button"
          aria-label="Restore VORTEX notch"
          data-island-state={machineState}
          data-dock-mode="BUMP"
          data-reduced-motion={reducedMotion ? "true" : "false"}
          data-island-height={BUMP_DIMENSIONS.height}
          onClick={onWakeFromBump}
          initial={reducedMotion ? false : { opacity: 0.7, scaleX: 0.85 }}
          animate={{
            width: BUMP_DIMENSIONS.width,
            height: BUMP_DIMENSIONS.height,
            opacity: 1,
            scaleX: 1,
          }}
          transition={transition}
          className="group flex cursor-pointer items-center justify-center rounded-b-full bg-black shadow-none transition-colors hover:bg-[#141416]"
        >
          <span className="h-[2px] w-8 rounded-full bg-white/30 transition-colors group-hover:bg-[#F58220]" />
        </motion.button>
      </div>
    );
  }

  const targetWidth = isExpanded ? dimensions.width : COMPACT_DIMENSIONS.width;
  const targetHeight = isExpanded ? dimensions.height : COMPACT_DIMENSIONS.height;
  const earSize = isExpanded ? 14 : 10;
  const bodyWidth = isNotch ? targetWidth - earSize * 2 : targetWidth;
  const borderRadius = isNotch
    ? isExpanded
      ? "0px 0px 26px 26px"
      : "0px 0px 14px 14px"
    : isExpanded
      ? "26px"
      : "9999px";

  return (
    /* Always anchor to top-center (items-start justify-center) in BOTH NOTCH & FLOATING so expand/collapse never jumps vertically or shifts off-center */
    <div className="flex h-screen w-screen items-start justify-center bg-transparent">
      <div className="relative flex items-start justify-center bg-transparent">
        {/* Left inverted SVG notch ear in NOTCH mode */}
        {isNotch && (
          <motion.svg
            aria-hidden="true"
            data-testid="notch-ear-left"
            animate={{ width: earSize, height: earSize, opacity: isDismissing ? 0 : 1 }}
            transition={transition}
            viewBox="0 0 14 14"
            className="pointer-events-none shrink-0"
          >
            <path d="M0 0 H14 V14 C14 6.268 7.732 0 0 0 Z" fill="#000000" />
          </motion.svg>
        )}

        <motion.section
          aria-label="VORTEX Dynamic Island"
          data-island-state={machineState}
          data-dock-mode={dockMode}
          data-reduced-motion={reducedMotion ? "true" : "false"}
          data-island-height={targetHeight}
          initial={
            reducedMotion
              ? false
              : {
                  width: COMPACT_DIMENSIONS.width - 20,
                  height: COMPACT_DIMENSIONS.height,
                  opacity: 0,
                  scale: 0.96,
                }
          }
          animate={{
            width: bodyWidth,
            height: targetHeight,
            borderRadius,
            opacity: isDismissing ? 0 : 1,
            scale: isDismissing ? 0.95 : 1,
          }}
          transition={transition}
          onMouseEnter={() => onHoverChange?.(true)}
          onMouseLeave={() => onHoverChange?.(false)}
          onFocusCapture={() => onFocusChange?.(true)}
          onBlurCapture={() => onFocusChange?.(false)}
          className={`relative select-none overflow-hidden bg-black text-white shadow-none will-change-transform ${
            isNotch ? "" : "border border-white/[0.08]"
          } ${isPinned ? "ring-1 ring-inset ring-[#F58220]/70" : ""}`}
        >
          {children}
        </motion.section>

        {/* Right inverted SVG notch ear in NOTCH mode */}
        {isNotch && (
          <motion.svg
            aria-hidden="true"
            data-testid="notch-ear-right"
            animate={{ width: earSize, height: earSize, opacity: isDismissing ? 0 : 1 }}
            transition={transition}
            viewBox="0 0 14 14"
            className="pointer-events-none shrink-0"
          >
            <path d="M14 0 H0 V14 C0 6.268 6.268 0 14 0 Z" fill="#000000" />
          </motion.svg>
        )}
      </div>
    </div>
  );
}
