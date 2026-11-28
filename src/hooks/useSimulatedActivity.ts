import { useEffect } from "react";
import { useIslandStore } from "../stores/useIslandStore";
import type { SimulatedActivity } from "../types/island";

const SIMULATED_STATES: SimulatedActivity[] = [
  { mode: "STANDBY", label: "CORE ACTIVE" },
  { mode: "READY", label: "SYSTEM READY" },
  { mode: "SYNCED", label: "ISLAND LINKED" },
];

export function useSimulatedActivity(active: boolean): SimulatedActivity {
  const simulatedActivity = useIslandStore((state) => state.simulatedActivity);
  const setSimulatedActivity = useIslandStore((state) => state.setSimulatedActivity);

  useEffect(() => {
    if (!active) return;

    let index = 0;
    const interval = window.setInterval(() => {
      index = (index + 1) % SIMULATED_STATES.length;
      setSimulatedActivity(SIMULATED_STATES[index]);
    }, 6_000);

    return () => {
      window.clearInterval(interval);
    };
  }, [active, setSimulatedActivity]);

  return simulatedActivity;
}
