import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { getFadeTransition } from "../animations/animationConfig";
import { createContentVariants } from "../animations/transitionVariants";
import type { EventPriority, IslandEvent } from "../events/eventTypes";

interface EventPresentationProps {
  activeEvent: IslandEvent | null;
  queuedCount: number;
  reducedMotion: boolean;
  onDismiss: () => void;
}

const PRIORITY_BADGE_STYLES: Record<EventPriority, string> = {
  CRITICAL: "border-rose-400/50 bg-rose-500/20 text-rose-200",
  HIGH: "border-cyan-400/50 bg-cyan-500/20 text-cyan-200",
  NORMAL: "border-blue-400/40 bg-blue-500/15 text-blue-200",
  LOW: "border-white/15 bg-white/[0.06] text-slate-300",
};

export function EventPresentation({
  activeEvent,
  queuedCount,
  reducedMotion,
  onDismiss,
}: EventPresentationProps) {
  const variants = createContentVariants(reducedMotion);
  const transition = getFadeTransition(reducedMotion);

  return (
    <div className="min-h-[60px] rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-2">
      <AnimatePresence mode="wait">
        {activeEvent ? (
          <motion.div
            key={activeEvent.id}
            variants={variants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={transition}
            className="flex items-start justify-between gap-2"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold tracking-[0.14em] ${PRIORITY_BADGE_STYLES[activeEvent.priority]}`}
                >
                  {activeEvent.priority}
                </span>
                {queuedCount > 0 && (
                  <span className="text-[10px] text-slate-400">
                    +{queuedCount} queued
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-[12px] font-semibold text-slate-100">
                {activeEvent.title}
              </p>
              {activeEvent.subtitle && (
                <p className="truncate text-[10px] text-slate-400">
                  {activeEvent.subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss current event"
              className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-slate-400 transition-colors hover:border-white/25 hover:text-slate-100"
            >
              <X className="h-3 w-3" />
            </button>
          </motion.div>
        ) : (
          <motion.div
            key="idle-event-slot"
            variants={variants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={transition}
            className="flex h-[44px] items-center justify-between"
          >
            <div>
              <p className="text-[11px] font-medium text-slate-200">
                Interaction Engine Ready
              </p>
              <p className="text-[10px] text-slate-400">
                Simulated event surface — no active alerts
              </p>
            </div>
            <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 text-[9px] font-medium tracking-[0.12em] text-cyan-300">
              IDLE
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
