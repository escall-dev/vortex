import {
  DEFAULT_AUTO_DISMISS_MS,
  isEventExpired,
  isHigherPriority,
} from "./eventPriority";
import {
  applyHidePolicyToQueue,
  popNextValidEvent,
  pruneExpiredEvents,
  upsertQueueEvent,
} from "./eventQueue";
import type {
  EventCoordinatorState,
  EventDispatchResult,
  EventHidePolicy,
  IslandEvent,
  IslandEventInput,
} from "./eventTypes";

let eventCounter = 0;

export function createIslandEvent(input: IslandEventInput, now = Date.now()): IslandEvent {
  eventCounter += 1;
  const id = input.id ?? `evt-${now}-${eventCounter}`;
  const dedupeKey = input.dedupeKey ?? id;
  const defaultDismiss = DEFAULT_AUTO_DISMISS_MS[input.priority];

  return {
    id,
    dedupeKey,
    priority: input.priority,
    category: input.category ?? "activity",
    title: input.title,
    subtitle: input.subtitle,
    createdAt: input.createdAt ?? now,
    expiresAt: input.expiresAt,
    autoDismissMs:
      input.autoDismissMs !== undefined
        ? input.autoDismissMs
        : defaultDismiss ?? undefined,
    wakeIfHidden: input.wakeIfHidden ?? input.priority !== "LOW",
  };
}

export function dispatchEventToCoordinator(
  current: EventCoordinatorState,
  input: IslandEventInput,
  now = Date.now(),
): EventDispatchResult {
  const incoming = createIslandEvent(input, now);

  if (isEventExpired(incoming, now)) {
    return {
      state: {
        activeEvent:
          current.activeEvent && !isEventExpired(current.activeEvent, now)
            ? current.activeEvent
            : null,
        queue: pruneExpiredEvents(current.queue, now),
      },
      accepted: false,
      action: "rejected_expired",
      event: null,
    };
  }

  const validActive =
    current.activeEvent && !isEventExpired(current.activeEvent, now)
      ? current.activeEvent
      : null;
  const validQueue = pruneExpiredEvents(current.queue, now);

  // Deduplicate against currently active event
  if (
    validActive &&
    (validActive.dedupeKey === incoming.dedupeKey || validActive.id === incoming.id)
  ) {
    const updated: IslandEvent = {
      ...validActive,
      ...incoming,
    };
    return {
      state: { activeEvent: updated, queue: validQueue },
      accepted: true,
      action: "updated_active",
      event: updated,
    };
  }

  // No active event -> activate immediately
  if (!validActive) {
    return {
      state: { activeEvent: incoming, queue: validQueue },
      accepted: true,
      action: "activated",
      event: incoming,
    };
  }

  // Higher priority interrupts current active event; preserve interrupted event in queue
  if (isHigherPriority(incoming.priority, validActive.priority)) {
    const { queue: nextQueue } = upsertQueueEvent(validQueue, validActive, now);
    return {
      state: { activeEvent: incoming, queue: nextQueue },
      accepted: true,
      action: "interrupted",
      event: incoming,
    };
  }

  // Equal or lower priority -> enqueue (deduplicating if already queued)
  const { queue: nextQueue, updatedExisting } = upsertQueueEvent(
    validQueue,
    incoming,
    now,
  );
  return {
    state: { activeEvent: validActive, queue: nextQueue },
    accepted: true,
    action: updatedExisting ? "updated_queued" : "queued",
    event: incoming,
  };
}

export function dismissActiveFromCoordinator(
  current: EventCoordinatorState,
  now = Date.now(),
): EventCoordinatorState {
  const { next, remaining } = popNextValidEvent(current.queue, now);
  return {
    activeEvent: next,
    queue: remaining,
  };
}

export function promoteNextQueuedEvent(
  current: EventCoordinatorState,
  now = Date.now(),
): EventCoordinatorState {
  if (current.activeEvent && !isEventExpired(current.activeEvent, now)) {
    return {
      activeEvent: current.activeEvent,
      queue: pruneExpiredEvents(current.queue, now),
    };
  }
  const { next, remaining } = popNextValidEvent(current.queue, now);
  return {
    activeEvent: next,
    queue: remaining,
  };
}

export function applyHidePolicyToCoordinator(
  current: EventCoordinatorState,
  policy: EventHidePolicy,
  now = Date.now(),
): EventCoordinatorState {
  return applyHidePolicyToQueue(current.activeEvent, current.queue, policy, now);
}
