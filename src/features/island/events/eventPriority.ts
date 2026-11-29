import type { EventPriority, IslandEvent } from "./eventTypes";

export const PRIORITY_WEIGHT: Record<EventPriority, number> = {
  CRITICAL: 4,
  HIGH: 3,
  NORMAL: 2,
  LOW: 1,
};

export const DEFAULT_AUTO_DISMISS_MS: Record<EventPriority, number | null> = {
  CRITICAL: null, // Critical events require explicit dismissal or expiration
  HIGH: 6_000,
  NORMAL: 4_500,
  LOW: 3_500,
};

export function getPriorityWeight(priority: EventPriority): number {
  return PRIORITY_WEIGHT[priority];
}

/**
 * Deterministic comparator: higher priority first; ties broken by earliest createdAt, then id.
 */
export function compareEvents(a: IslandEvent, b: IslandEvent): number {
  const weightDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
  if (weightDiff !== 0) return weightDiff;

  const timeDiff = a.createdAt - b.createdAt;
  if (timeDiff !== 0) return timeDiff;

  return a.id.localeCompare(b.id);
}

export function isHigherPriority(incoming: EventPriority, current: EventPriority): boolean {
  return PRIORITY_WEIGHT[incoming] > PRIORITY_WEIGHT[current];
}

export function isEventExpired(event: IslandEvent, now: number): boolean {
  return typeof event.expiresAt === "number" && event.expiresAt <= now;
}
