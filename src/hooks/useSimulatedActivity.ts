import { useIslandStore } from "../stores/useIslandStore";
import type { SimulatedActivity } from "../types/island";

/**
 * Returns the static standby activity state without running a background interval,
 * preventing unnecessary periodic React re-renders while idle.
 */
export function useSimulatedActivity(_active: boolean): SimulatedActivity {
  return useIslandStore((state) => state.simulatedActivity);
}
