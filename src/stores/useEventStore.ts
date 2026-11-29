import { create } from "zustand";
import type { EventCoordinatorState, IslandEvent } from "../features/island/events/eventTypes";

interface EventStoreState {
  activeEvent: IslandEvent | null;
  queue: IslandEvent[];
  lastDispatchedAt: number | null;
  _applyCoordinatorState: (state: EventCoordinatorState, dispatchedAt?: number) => void;
  _reset: () => void;
}

export const useEventStore = create<EventStoreState>((set) => ({
  activeEvent: null,
  queue: [],
  lastDispatchedAt: null,
  _applyCoordinatorState: (state, dispatchedAt) =>
    set((prev) => ({
      activeEvent: state.activeEvent,
      queue: state.queue,
      lastDispatchedAt: dispatchedAt ?? prev.lastDispatchedAt,
    })),
  _reset: () => set({ activeEvent: null, queue: [], lastDispatchedAt: null }),
}));
