import { create } from "zustand";
import {
  createInitialMachineSnapshot,
  type IslandDestinationState,
  type IslandPresentationState,
  type StateMachineSnapshot,
  type TransitionReason,
} from "../features/island/engine/islandStateMachine";
import type { IslandStatus, SimulatedActivity } from "../types/island";

export interface IslandDimensions {
  width: number;
  height: number;
}

export const COMPACT_DIMENSIONS: IslandDimensions = { width: 380, height: 64 };
export const EXPANDED_DIMENSIONS: IslandDimensions = { width: 440, height: 176 };

interface IslandStoreState {
  // Presentation & state machine snapshot
  currentState: IslandPresentationState;
  previousState: IslandPresentationState | null;
  targetState: IslandDestinationState | null;
  transitionReason: TransitionReason;
  transitionTimestamp: number;

  // Native window mirror
  visible: boolean;
  alwaysOnTop: boolean;
  dimensions: IslandDimensions;
  initialized: boolean;
  lastError: string | null;

  // Phase 01 simulated compact status compatibility
  simulatedActivity: SimulatedActivity;

  // Engine-only internal mutations (do not call directly from React components)
  _applySnapshot: (snapshot: StateMachineSnapshot, visible: boolean) => void;
  _setDimensions: (dimensions: IslandDimensions) => void;
  _setNativeStatus: (status: IslandStatus) => void;
  _setError: (error: string | null) => void;
  setVisible: (visible: boolean) => void;
  setStatus: (status: IslandStatus) => void;
  setSimulatedActivity: (activity: SimulatedActivity) => void;
}

const DEFAULT_ACTIVITY: SimulatedActivity = {
  mode: "STANDBY",
  label: "CORE ACTIVE",
};

const initialSnapshot = createInitialMachineSnapshot("COMPACT");

export const useIslandStore = create<IslandStoreState>((set) => ({
  ...initialSnapshot,
  visible: true,
  alwaysOnTop: true,
  dimensions: COMPACT_DIMENSIONS,
  initialized: false,
  lastError: null,
  simulatedActivity: DEFAULT_ACTIVITY,

  _applySnapshot: (snapshot, visible) =>
    set({
      currentState: snapshot.currentState,
      previousState: snapshot.previousState,
      targetState: snapshot.targetState,
      transitionReason: snapshot.transitionReason,
      transitionTimestamp: snapshot.transitionTimestamp,
      visible,
    }),

  _setDimensions: (dimensions) => set({ dimensions }),

  _setNativeStatus: (status) =>
    set({
      visible: status.visible,
      alwaysOnTop: status.always_on_top,
      dimensions: { width: status.width, height: status.height },
      initialized: true,
    }),

  _setError: (lastError) => set({ lastError }),

  setVisible: (visible) => set({ visible }),

  setStatus: (status) =>
    set({
      visible: status.visible,
      alwaysOnTop: status.always_on_top,
      dimensions: { width: status.width, height: status.height },
      initialized: true,
    }),

  setSimulatedActivity: (simulatedActivity) => set({ simulatedActivity }),
}));
