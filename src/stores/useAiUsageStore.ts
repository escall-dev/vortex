import { create } from "zustand";
import {
  aiUsageService,
  type AntigravityUsageSnapshot,
} from "../services/native/aiUsageService";

interface AiUsageStoreState {
  snapshot: AntigravityUsageSnapshot | null;
  isLoading: boolean;
  error: string | null;

  applySnapshot: (snapshot: AntigravityUsageSnapshot) => void;
  refreshUsage: () => Promise<AntigravityUsageSnapshot | null>;
  _reset: () => void;
}

export const useAiUsageStore = create<AiUsageStoreState>((set, get) => ({
  snapshot: null,
  isLoading: false,
  error: null,

  applySnapshot: (snapshot) =>
    set({
      snapshot,
      isLoading: false,
      error: null,
    }),

  refreshUsage: async () => {
    set({ isLoading: true, error: null });
    try {
      const snap = await aiUsageService.getAiUsageSnapshot();
      if (snap) {
        get().applySnapshot(snap);
      } else {
        set({ isLoading: false });
      }
      return snap;
    } catch (err) {
      set({ isLoading: false, error: String(err) });
      return null;
    }
  },

  _reset: () =>
    set({
      snapshot: null,
      isLoading: false,
      error: null,
    }),
}));
