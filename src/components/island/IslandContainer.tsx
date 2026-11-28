import { motion } from "motion/react";
import type { ReactNode } from "react";

interface IslandContainerProps {
  visible: boolean;
  children: ReactNode;
}

export function IslandContainer({ visible, children }: IslandContainerProps) {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-transparent">
      <motion.section
        aria-label="VORTEX Dynamic Island"
        initial={{ opacity: 0, scale: 0.96, y: -4 }}
        animate={
          visible
            ? { opacity: 1, scale: 1, y: 0 }
            : { opacity: 0, scale: 0.96, y: -4 }
        }
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative h-[64px] w-[380px] select-none overflow-hidden rounded-[32px] border border-blue-400/25 bg-[#0a0d14]/92 text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_20px_rgba(34,211,238,0.14)] backdrop-blur-xl"
      >
        {/* Subtle top-edge electric cyan/blue rim accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-[1px] bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent"
        />
        {children}
      </motion.section>
    </div>
  );
}
