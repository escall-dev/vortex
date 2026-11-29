export type EventPriority = "CRITICAL" | "HIGH" | "NORMAL" | "LOW";

export type SimulatedEventCategory = "system" | "alert" | "activity" | "status";

export type EventHidePolicy = "preserve_critical" | "clear_all" | "preserve_all";

export interface IslandEvent {
  id: string;
  dedupeKey: string;
  priority: EventPriority;
  category: SimulatedEventCategory;
  title: string;
  subtitle?: string;
  createdAt: number;
  expiresAt?: number;
  autoDismissMs?: number;
  /** If true, event can wake the island from HIDDEN. */
  wakeIfHidden?: boolean;
}

export interface IslandEventInput {
  id?: string;
  dedupeKey?: string;
  priority: EventPriority;
  category?: SimulatedEventCategory;
  title: string;
  subtitle?: string;
  createdAt?: number;
  expiresAt?: number;
  autoDismissMs?: number;
  wakeIfHidden?: boolean;
}

export interface EventCoordinatorState {
  activeEvent: IslandEvent | null;
  queue: IslandEvent[];
}

export interface EventDispatchResult {
  state: EventCoordinatorState;
  accepted: boolean;
  action: "activated" | "updated_active" | "interrupted" | "queued" | "updated_queued" | "rejected_expired";
  event: IslandEvent | null;
}
