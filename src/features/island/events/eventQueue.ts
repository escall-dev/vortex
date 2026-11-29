import { compareEvents, isEventExpired } from "./eventPriority";
import type { EventHidePolicy, IslandEvent } from "./eventTypes";

export function pruneExpiredEvents(events: readonly IslandEvent[], now: number): IslandEvent[] {
  return events.filter((evt) => !isEventExpired(evt, now));
}

export function sortEventQueue(events: readonly IslandEvent[]): IslandEvent[] {
  return [...events].sort(compareEvents);
}

export function upsertQueueEvent(
  queue: readonly IslandEvent[],
  incoming: IslandEvent,
  now: number,
): { queue: IslandEvent[]; updatedExisting: boolean } {
  const valid = pruneExpiredEvents(queue, now);
  const existingIdx = valid.findIndex(
    (evt) => evt.dedupeKey === incoming.dedupeKey || evt.id === incoming.id,
  );

  if (existingIdx >= 0) {
    const next = [...valid];
    next[existingIdx] = {
      ...valid[existingIdx],
      ...incoming,
    };
    return { queue: sortEventQueue(next), updatedExisting: true };
  }

  return {
    queue: sortEventQueue([...valid, incoming]),
    updatedExisting: false,
  };
}

export function popNextValidEvent(
  queue: readonly IslandEvent[],
  now: number,
): { next: IslandEvent | null; remaining: IslandEvent[] } {
  const valid = sortEventQueue(pruneExpiredEvents(queue, now));
  if (valid.length === 0) {
    return { next: null, remaining: [] };
  }
  const [next, ...remaining] = valid;
  return { next, remaining };
}

export function applyHidePolicyToQueue(
  activeEvent: IslandEvent | null,
  queue: readonly IslandEvent[],
  policy: EventHidePolicy,
  now: number,
): { activeEvent: IslandEvent | null; queue: IslandEvent[] } {
  const validQueue = pruneExpiredEvents(queue, now);
  const validActive = activeEvent && !isEventExpired(activeEvent, now) ? activeEvent : null;

  if (policy === "clear_all") {
    // Critical events are never silently discarded even under clear_all
    const criticals = sortEventQueue(
      [...(validActive ? [validActive] : []), ...validQueue].filter(
        (evt) => evt.priority === "CRITICAL",
      ),
    );
    return { activeEvent: null, queue: criticals };
  }

  if (policy === "preserve_all") {
    const combined = sortEventQueue([
      ...(validActive ? [validActive] : []),
      ...validQueue,
    ]);
    return { activeEvent: null, queue: combined };
  }

  // Default: preserve_critical — keep CRITICAL events in queue, drop transient non-critical events
  const preserved = sortEventQueue(
    [...(validActive ? [validActive] : []), ...validQueue].filter(
      (evt) => evt.priority === "CRITICAL",
    ),
  );
  return { activeEvent: null, queue: preserved };
}
