import { create } from "zustand";
import {
  createInitialMachineSnapshot,
  type IslandDestinationState,
  type IslandPresentationState,
  type StateMachineSnapshot,
  type TransitionReason,
} from "../features/island/engine/islandStateMachine";
import type { DockMode, IslandStatus, SimulatedActivity } from "../types/island";

export interface IslandDimensions {
  width: number;
  height: number;
}

export interface FloatingCoordinates {
  x: number;
  y: number;
}

export const COMPACT_DIMENSIONS: IslandDimensions = { width: 248, height: 32 };
export const EXPANDED_DIMENSIONS: IslandDimensions = { width: 440, height: 190 };
export const BUMP_DIMENSIONS: IslandDimensions = { width: 120, height: 8 };

interface IslandStoreState {
  // Presentation & state machine snapshot
  currentState: IslandPresentationState;
  previousState: IslandPresentationState | null;
  targetState: IslandDestinationState | null;
  transitionReason: TransitionReason;
  transitionTimestamp: number;

  // Docking state (NOTCH | FLOATING | BUMP)
  dockMode: DockMode;
  floatingPosition: FloatingCoordinates | null;

  // Native window mirror
  visible: boolean;
  manuallyClosed: boolean;
  alwaysOnTop: boolean;
  dimensions: IslandDimensions;
  initialized: boolean;
  lastError: string | null;

  // Phase 01 simulated compact status compatibility
  simulatedActivity: SimulatedActivity;

  // Engine-only internal mutations
  _applySnapshot: (snapshot: StateMachineSnapshot, visible: boolean) => void;
  _setDockMode: (dockMode: DockMode, position?: FloatingCoordinates | null) => void;
  _setManuallyClosed: (manuallyClosed: boolean) => void;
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
  dockMode: "NOTCH",
  floatingPosition: null,
  visible: true,
  manuallyClosed: false,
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

  _setDockMode: (dockMode, position) =>
    set((state) => ({
      dockMode,
      floatingPosition:
        position !== undefined
          ? position
          : dockMode === "FLOATING"
            ? state.floatingPosition
            : null,
    })),

  _setManuallyClosed: (manuallyClosed) => set({ manuallyClosed }),

  _setDimensions: (dimensions) => set({ dimensions }),

  _setNativeStatus: (status) =>
    set((state) => ({
      visible: status.visible,
      manuallyClosed: status.manually_closed ?? false,
      alwaysOnTop: status.always_on_top,
      dockMode: status.dock_mode ?? state.dockMode,
      floatingPosition:
        typeof status.x === "number" && typeof status.y === "number"
          ? { x: status.x, y: status.y }
          : status.dock_mode === "FLOATING"
            ? state.floatingPosition
            : null,
      dimensions: { width: status.width, height: status.height },
      initialized: true,
    })),

  _setError: (lastError) => set({ lastError }),

  setVisible: (visible) => set({ visible }),

  setStatus: (status) =>
    set((state) => ({
      visible: status.visible,
      alwaysOnTop: status.always_on_top,
      dockMode: status.dock_mode ?? state.dockMode,
      dimensions: { width: status.width, height: status.height },
      initialized: true,
    })),

  setSimulatedActivity: (simulatedActivity) => set({ simulatedActivity }),
}));
