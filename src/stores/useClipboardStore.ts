import { create } from "zustand";
import {
  clipboardService,
  type ClipboardCategory,
  type ClipboardEntry,
} from "../services/native/clipboardService";

let copiedResetTimer: ReturnType<typeof setTimeout> | null = null;

interface ClipboardStoreState {
  category: ClipboardCategory;
  items: ClipboardEntry[];
  copiedId: string | null;
  isLoading: boolean;
  error: string | null;

  setCategory: (category: ClipboardCategory) => void;
  applyHistory: (items: ClipboardEntry[]) => void;
  refreshHistory: () => Promise<ClipboardEntry[]>;
  copyItem: (id: string) => Promise<boolean>;
  toggleStar: (id: string) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  _reset: () => void;
}

export const useClipboardStore = create<ClipboardStoreState>((set, get) => ({
  category: "All",
  items: [],
  copiedId: null,
  isLoading: false,
  error: null,

  setCategory: (category) => set({ category }),

  applyHistory: (items) =>
    set({
      items,
      isLoading: false,
      error: null,
    }),

  refreshHistory: async () => {
    set({ isLoading: true, error: null });
    try {
      const items = await clipboardService.getHistory();
      set({ items, isLoading: false, error: null });
      return items;
    } catch (err) {
      set({ isLoading: false, error: String(err) });
      return [];
    }
  },

  copyItem: async (id) => {
    try {
      const ok = await clipboardService.copyItem(id);
      if (ok) {
        if (copiedResetTimer) {
          clearTimeout(copiedResetTimer);
        }
        set({ copiedId: id, error: null });
        copiedResetTimer = setTimeout(() => {
          if (get().copiedId === id) {
            set({ copiedId: null });
          }
        }, 1200);
      }
      return ok;
    } catch (err) {
      set({ error: String(err) });
      return false;
    }
  },

  toggleStar: async (id) => {
    set((state) => ({
      items: state.items.map((item) =>
        item.id === id ? { ...item, starred: !item.starred } : item,
      ),
    }));
    try {
      const updated = await clipboardService.togglePin(id);
      if (updated) {
        set({ items: updated, error: null });
      }
    } catch (err) {
      set({ error: String(err) });
    }
  },

  deleteItem: async (id) => {
    set((state) => ({
      items: state.items.filter((item) => item.id !== id),
    }));
    try {
      const updated = await clipboardService.deleteItem(id);
      if (updated) {
        set({ items: updated, error: null });
      }
    } catch (err) {
      set({ error: String(err) });
    }
  },

  clearHistory: async () => {
    // Preserve pinned/starred entries locally while awaiting native confirmation
    set((state) => ({
      items: state.items.filter((item) => item.starred),
    }));
    try {
      const updated = await clipboardService.clearHistory();
      if (updated) {
        set({ items: updated, error: null });
      }
    } catch (err) {
      set({ error: String(err) });
    }
  },

  _reset: () => {
    if (copiedResetTimer) {
      clearTimeout(copiedResetTimer);
      copiedResetTimer = null;
    }
    set({
      category: "All",
      items: [],
      copiedId: null,
      isLoading: false,
      error: null,
    });
  },
}));
