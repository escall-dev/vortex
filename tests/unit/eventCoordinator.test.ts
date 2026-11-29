import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import {
  applyHidePolicyToCoordinator,
  dismissActiveFromCoordinator,
  dispatchEventToCoordinator,
} from "../../src/features/island/events/eventCoordinator";
import type { EventCoordinatorState } from "../../src/features/island/events/eventTypes";
import { useEventStore } from "../../src/stores/useEventStore";
import { useIslandStore } from "../../src/stores/useIslandStore";

describe("Event Coordination Engine", () => {
  const empty: EventCoordinatorState = { activeEvent: null, queue: [] };

  it("orders events by priority and interrupts lower-priority active events", () => {
    const s1 = dispatchEventToCoordinator(
      empty,
      { id: "e-low", priority: "LOW", title: "Low status", createdAt: 100 },
      100,
    );
    expect(s1.action).toBe("activated");
    expect(s1.state.activeEvent?.id).toBe("e-low");

    const s2 = dispatchEventToCoordinator(
      s1.state,
      { id: "e-high", priority: "HIGH", title: "High alert", createdAt: 110 },
      110,
    );
    expect(s2.action).toBe("interrupted");
    expect(s2.state.activeEvent?.id).toBe("e-high");
    expect(s2.state.queue.map((e) => e.id)).toEqual(["e-low"]);

    const s3 = dispatchEventToCoordinator(
      s2.state,
      { id: "e-normal", priority: "NORMAL", title: "Normal update", createdAt: 120 },
      120,
    );
    expect(s3.action).toBe("queued");
    expect(s3.state.queue.map((e) => e.id)).toEqual(["e-normal", "e-low"]);

    const s4 = dispatchEventToCoordinator(
      s3.state,
      { id: "e-crit", priority: "CRITICAL", title: "Critical fault", createdAt: 130 },
      130,
    );
    expect(s4.action).toBe("interrupted");
    expect(s4.state.activeEvent?.id).toBe("e-crit");
    expect(s4.state.queue.map((e) => e.id)).toEqual(["e-high", "e-normal", "e-low"]);
  });

  it("deduplicates active and queued events by dedupeKey", () => {
    const s1 = dispatchEventToCoordinator(
      empty,
      { id: "a1", dedupeKey: "sync", priority: "HIGH", title: "Sync 10%", createdAt: 100 },
      100,
    );
    const s2 = dispatchEventToCoordinator(
      s1.state,
      { id: "a2", dedupeKey: "sync", priority: "HIGH", title: "Sync 50%", createdAt: 120 },
      120,
    );
    expect(s2.action).toBe("updated_active");
    expect(s2.state.activeEvent?.title).toBe("Sync 50%");
    expect(s2.state.queue).toHaveLength(0);

    const s3 = dispatchEventToCoordinator(
      s2.state,
      { id: "b1", dedupeKey: "bg", priority: "NORMAL", title: "Task 1", createdAt: 130 },
      130,
    );
    const s4 = dispatchEventToCoordinator(
      s3.state,
      { id: "b2", dedupeKey: "bg", priority: "NORMAL", title: "Task 2", createdAt: 140 },
      140,
    );
    expect(s4.action).toBe("updated_queued");
    expect(s4.state.queue).toHaveLength(1);
    expect(s4.state.queue[0]?.title).toBe("Task 2");
  });

  it("rejects expired events and skips expired queued events on dismissal", () => {
    const rejected = dispatchEventToCoordinator(
      empty,
      { id: "old", priority: "HIGH", title: "Expired", createdAt: 100, expiresAt: 150 },
      200,
    );
    expect(rejected.accepted).toBe(false);
    expect(rejected.action).toBe("rejected_expired");

    const s1 = dispatchEventToCoordinator(
      empty,
      { id: "active", priority: "HIGH", title: "Active", createdAt: 100 },
      100,
    );
    const s2 = dispatchEventToCoordinator(
      s1.state,
      { id: "expiring", priority: "NORMAL", title: "Will expire", createdAt: 110, expiresAt: 300 },
      110,
    );
    const s3 = dispatchEventToCoordinator(
      s2.state,
      { id: "valid", priority: "LOW", title: "Still valid", createdAt: 120, expiresAt: 900 },
      120,
    );

    const afterDismiss = dismissActiveFromCoordinator(s3.state, 400);
    expect(afterDismiss.activeEvent?.id).toBe("valid");
    expect(afterDismiss.queue).toHaveLength(0);
  });

  it("never silently discards CRITICAL events on hide policy", () => {
    const s1 = dispatchEventToCoordinator(
      empty,
      { id: "crit", priority: "CRITICAL", title: "Critical", createdAt: 100 },
      100,
    );
    const s2 = dispatchEventToCoordinator(
      s1.state,
      { id: "norm", priority: "NORMAL", title: "Transient", createdAt: 110 },
      110,
    );

    const preserved = applyHidePolicyToCoordinator(s2.state, "preserve_critical", 200);
    expect(preserved.activeEvent).toBeNull();
    expect(preserved.queue.map((e) => e.id)).toEqual(["crit"]);

    const cleared = applyHidePolicyToCoordinator(s2.state, "clear_all", 200);
    expect(cleared.queue.map((e) => e.id)).toEqual(["crit"]);
  });

  describe("Auto-dismissal & Pinned-state timer behavior", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      interactionEngine.resetForTest("COMPACT");
    });

    afterEach(() => {
      interactionEngine.dispose();
      vi.useRealTimers();
    });

    it("auto-dismisses temporary NORMAL events after configured delay", async () => {
      await interactionEngine.dispatchIslandEvent({
        id: "temp-1",
        priority: "NORMAL",
        title: "Temporary notice",
        autoDismissMs: 2000,
      });
      expect(useEventStore.getState().activeEvent?.id).toBe("temp-1");

      vi.advanceTimersByTime(2000);
      expect(useEventStore.getState().activeEvent).toBeNull();
    });

    it("disables automatic dismissal when PINNED and does not auto-dismiss CRITICAL events", async () => {
      await interactionEngine.dispatchIslandEvent({
        id: "temp-2",
        priority: "NORMAL",
        title: "Pinned notice",
        autoDismissMs: 1500,
      });
      await interactionEngine.pinIsland("user_pin");
      expect(useIslandStore.getState().currentState).toBe("PINNED");

      vi.advanceTimersByTime(5000);
      expect(useEventStore.getState().activeEvent?.id).toBe("temp-2");
      expect(useIslandStore.getState().currentState).toBe("PINNED");

      // Unpinning resumes auto-dismissal for non-critical events
      await interactionEngine.unpinIsland("user_unpin");
      vi.advanceTimersByTime(1500);
      expect(useEventStore.getState().activeEvent).toBeNull();

      // Critical events do not auto-dismiss even in COMPACT
      await interactionEngine.dispatchIslandEvent({
        id: "crit-1",
        priority: "CRITICAL",
        title: "Critical stay",
      });
      vi.advanceTimersByTime(60_000);
      expect(useEventStore.getState().activeEvent?.id).toBe("crit-1");
    });
  });
});
