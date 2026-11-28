import { motion } from "motion/react";
import type { SimulatedActivityMode } from "../../types/island";

interface ActivityIndicatorProps {
  mode: SimulatedActivityMode;
  active: boolean;
}

const BAR_HEIGHTS: Record<SimulatedActivityMode, [number, number, number]> = {
  STANDBY: [6, 12, 8],
  READY: [10, 16, 12],
  SYNCED: [14, 10, 16],
};

export function ActivityIndicator({ mode, active }: ActivityIndicatorProps) {
  const heights = BAR_HEIGHTS[mode];

  return (
    <div
      className="flex items-center gap-[3px]"
      aria-label={`Simulated activity: ${mode.toLowerCase()}`}
    >
      <motion.span
        className="mr-1.5 h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]"
        animate={
          active
            ? { opacity: [0.65, 1, 0.65], scale: [0.92, 1.08, 0.92] }
            : { opacity: 0.4, scale: 1 }
        }
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
      />
      {heights.map((height, idx) => (
        <motion.span
          key={idx}
          className="w-[2.5px] rounded-full bg-gradient-to-t from-blue-500 to-cyan-300"
          animate={
            active
              ? { height: [Math.max(4, height - 4), height, Math.max(4, height - 4)] }
              : { height: 5 }
          }
          transition={{
            duration: 1.4 + idx * 0.2,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          style={{ height }}
        />
      ))}
    </div>
  );
}
