import { create } from "zustand";
import {
  DEFAULT_EXPANDED_VIEW_ID,
  type ExpandedViewId,
} from "../features/island/views/viewRegistry";

interface ExpandedViewStoreState {
  activeViewId: ExpandedViewId;
  direction: 1 | -1;
  _setActiveView: (viewId: ExpandedViewId, direction?: 1 | -1) => void;
  _reset: () => void;
}

export const useExpandedViewStore = create<ExpandedViewStoreState>((set) => ({
  activeViewId: DEFAULT_EXPANDED_VIEW_ID,
  direction: 1,
  _setActiveView: (activeViewId, direction = 1) => set({ activeViewId, direction }),
  _reset: () => set({ activeViewId: DEFAULT_EXPANDED_VIEW_ID, direction: 1 }),
}));
