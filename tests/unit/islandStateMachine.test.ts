import { describe, expect, it } from "vitest";
import {
  canTransition,
  createInitialMachineSnapshot,
  transitionIslandState,
} from "../../src/features/island/engine/islandStateMachine";

describe("Island State Machine", () => {
  it("supports all core valid transitions with metadata", () => {
    const t0 = createInitialMachineSnapshot("HIDDEN", 1000);

    // HIDDEN -> APPEARING
    const r1 = transitionIslandState(t0, "APPEARING", "user_show", {
      targetState: "COMPACT",
      now: 1100,
    });
    expect(r1.ok).toBe(true);
    expect(r1.snapshot.currentState).toBe("APPEARING");
    expect(r1.snapshot.previousState).toBe("HIDDEN");
    expect(r1.snapshot.targetState).toBe("COMPACT");
    expect(r1.snapshot.transitionReason).toBe("user_show");
    expect(r1.snapshot.transitionTimestamp).toBe(1100);

    // APPEARING -> COMPACT
    const r2 = transitionIslandState(r1.snapshot, "COMPACT", "animation_complete", {
      now: 1280,
    });
    expect(r2.ok).toBe(true);
    expect(r2.snapshot.currentState).toBe("COMPACT");
    expect(r2.snapshot.previousState).toBe("APPEARING");

    // COMPACT -> EXPANDED
    const r3 = transitionIslandState(r2.snapshot, "EXPANDED", "user_expand", {
      now: 1500,
    });
    expect(r3.ok).toBe(true);
    expect(r3.snapshot.currentState).toBe("EXPANDED");

    // EXPANDED -> COMPACT
    const r4 = transitionIslandState(r3.snapshot, "COMPACT", "user_collapse", {
      now: 1700,
    });
    expect(r4.ok).toBe(true);
    expect(r4.snapshot.currentState).toBe("COMPACT");

    // COMPACT -> PINNED -> COMPACT
    const r5 = transitionIslandState(r4.snapshot, "PINNED", "user_pin", { now: 1900 });
    expect(r5.ok).toBe(true);
    expect(r5.snapshot.currentState).toBe("PINNED");

    const r6 = transitionIslandState(r5.snapshot, "COMPACT", "user_unpin", { now: 2100 });
    expect(r6.ok).toBe(true);
    expect(r6.snapshot.currentState).toBe("COMPACT");

    // COMPACT -> DISMISSING -> HIDDEN
    const r7 = transitionIslandState(r6.snapshot, "DISMISSING", "user_hide", { now: 2300 });
    expect(r7.ok).toBe(true);
    expect(r7.snapshot.currentState).toBe("DISMISSING");

    const r8 = transitionIslandState(r7.snapshot, "HIDDEN", "animation_complete", {
      now: 2500,
    });
    expect(r8.ok).toBe(true);
    expect(r8.snapshot.currentState).toBe("HIDDEN");
  });

  it("rejects invalid transitions without mutating state", () => {
    const hidden = createInitialMachineSnapshot("HIDDEN", 1000);

    for (const invalidTarget of ["COMPACT", "EXPANDED", "PINNED", "DISMISSING", "HIDDEN"] as const) {
      expect(canTransition("HIDDEN", invalidTarget)).toBe(false);
      const res = transitionIslandState(hidden, invalidTarget, "user_show");
      expect(res.ok).toBe(false);
      expect(res.snapshot).toBe(hidden);
      expect(res.error).toContain("Invalid island transition");
    }

    const compact = createInitialMachineSnapshot("COMPACT", 1000);
    const directHide = transitionIslandState(compact, "HIDDEN", "user_hide");
    expect(directHide.ok).toBe(false);
    expect(directHide.snapshot.currentState).toBe("COMPACT");
  });

  it("supports interrupting DISMISSING back to APPEARING or PINNED", () => {
    const dismissing = createInitialMachineSnapshot("DISMISSING", 1000);

    const interrupted = transitionIslandState(dismissing, "APPEARING", "event_interrupt", {
      targetState: "COMPACT",
      now: 1050,
    });
    expect(interrupted.ok).toBe(true);
    expect(interrupted.snapshot.currentState).toBe("APPEARING");
    expect(interrupted.snapshot.previousState).toBe("DISMISSING");

    const pinned = transitionIslandState(dismissing, "PINNED", "user_pin", {
      now: 1060,
    });
    expect(pinned.ok).toBe(true);
    expect(pinned.snapshot.currentState).toBe("PINNED");
  });
});
