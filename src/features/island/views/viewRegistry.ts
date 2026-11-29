import type { IslandDimensions } from "../../../stores/useIslandStore";

export type ExpandedViewId =
  | "media"
  | "system"
  | "notifications"
  | "sound"
  | "timer"
  | "stopwatch"
  | "ai-usage"
  | "calendar"
  | "settings"
  | "clipboard";

export type ViewHeightTier = "medium" | "standard" | "tall";

export interface ExpandedViewDefinition {
  id: ExpandedViewId;
  label: string;
  tier: ViewHeightTier;
  width: number;
  height: number;
}

export const VIEW_HEIGHTS: Record<ViewHeightTier, number> = {
  medium: 130,
  standard: 190,
  tall: 230,
};

export const EXPANDED_VIEW_WIDTH = 440;

export const DEFAULT_EXPANDED_VIEW_ID: ExpandedViewId = "media";

export const EXPANDED_VIEWS: readonly ExpandedViewDefinition[] = [
  { id: "media", label: "Media", tier: "standard", width: EXPANDED_VIEW_WIDTH, height: 190 },
  { id: "system", label: "System", tier: "tall", width: EXPANDED_VIEW_WIDTH, height: 230 },
  {
    id: "notifications",
    label: "Notifications",
    tier: "tall",
    width: EXPANDED_VIEW_WIDTH,
    height: 230,
  },
  { id: "sound", label: "Sound", tier: "medium", width: EXPANDED_VIEW_WIDTH, height: 130 },
  { id: "timer", label: "Timer", tier: "standard", width: EXPANDED_VIEW_WIDTH, height: 190 },
  {
    id: "stopwatch",
    label: "Stopwatch",
    tier: "standard",
    width: EXPANDED_VIEW_WIDTH,
    height: 190,
  },
  {
    id: "ai-usage",
    label: "AI Usage",
    tier: "standard",
    width: EXPANDED_VIEW_WIDTH,
    height: 190,
  },
  { id: "calendar", label: "Calendar", tier: "tall", width: EXPANDED_VIEW_WIDTH, height: 230 },
  { id: "settings", label: "Settings", tier: "tall", width: EXPANDED_VIEW_WIDTH, height: 230 },
  { id: "clipboard", label: "Clipboard", tier: "tall", width: EXPANDED_VIEW_WIDTH, height: 230 },
];

export function getExpandedView(id: ExpandedViewId): ExpandedViewDefinition {
  return EXPANDED_VIEWS.find((v) => v.id === id) ?? EXPANDED_VIEWS[0];
}

export function getDimensionsForView(id: ExpandedViewId): IslandDimensions {
  const view = getExpandedView(id);
  return { width: view.width, height: view.height };
}

export function getNextExpandedViewId(currentId: ExpandedViewId): ExpandedViewId {
  const idx = EXPANDED_VIEWS.findIndex((v) => v.id === currentId);
  const nextIdx = (idx + 1) % EXPANDED_VIEWS.length;
  return EXPANDED_VIEWS[nextIdx].id;
}

export function getPrevExpandedViewId(currentId: ExpandedViewId): ExpandedViewId {
  const idx = EXPANDED_VIEWS.findIndex((v) => v.id === currentId);
  const prevIdx = (idx - 1 + EXPANDED_VIEWS.length) % EXPANDED_VIEWS.length;
  return EXPANDED_VIEWS[prevIdx].id;
}
