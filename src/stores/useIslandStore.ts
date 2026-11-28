import { create } from "zustand";
import type { IslandStatus, SimulatedActivity } from "../types/island";

interface IslandStoreState {
  visible: boolean;
  alwaysOnTop: boolean;
  initialized: boolean;
  simulatedActivity: SimulatedActivity;
  setVisible: (visible: boolean) => void;
  setStatus: (status: IslandStatus) => void;
  setSimulatedActivity: (activity: SimulatedActivity) => void;
}

const DEFAULT_ACTIVITY: SimulatedActivity = {
  mode: "STANDBY",
  label: "CORE ACTIVE",
};

export const useIslandStore = create<IslandStoreState>((set) => ({
  visible: true,
  alwaysOnTop: true,
  initialized: false,
  simulatedActivity: DEFAULT_ACTIVITY,
  setVisible: (visible) => set({ visible }),
  setStatus: (status) =>
    set({
      visible: status.visible,
      alwaysOnTop: status.always_on_top,
      initialized: true,
    }),
  setSimulatedActivity: (simulatedActivity) => set({ simulatedActivity }),
}));
