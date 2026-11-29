import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import { NotificationsView } from "../../src/features/island/views/NotificationsView";
import { getDimensionsForView } from "../../src/features/island/views/viewRegistry";
import {
  formatRelativeTime,
  notificationService,
} from "../../src/services/native/notificationService";
import { useEventStore } from "../../src/stores/useEventStore";
import { useIslandStore } from "../../src/stores/useIslandStore";
import {
  MAX_NOTIFICATION_HISTORY,
  useNotificationStore,
} from "../../src/stores/useNotificationStore";

describe("Phase 05 Notification Center — Store, History, Expiration & Wake", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    interactionEngine.resetForTest("EXPANDED");
    interactionEngine.setReducedMotionOverride(true);
    useNotificationStore.getState()._reset();
  });

  afterEach(() => {
    interactionEngine.dispose();
    useNotificationStore.getState()._reset();
  });

  it("registers Notifications view at tall 440x230 dimensions", () => {
    expect(getDimensionsForView("notifications")).toEqual({ width: 440, height: 230 });
  });

  it("enforces bounded 50-item history, tracks unread count, and prunes expired notifications", () => {
    const base = 1_700_000_000_000;

    act(() => {
      for (let i = 0; i < 55; i++) {
        useNotificationStore.getState().receiveNotification(
          {
            id: `n-${i}`,
            app_name: "System",
            title: `Notice ${i}`,
            body: `Details for notice ${i}`,
            priority: "NORMAL",
            dispatchToIsland: false,
          },
          base + i * 1000,
        );
      }
    });

    const state = useNotificationStore.getState();
    expect(state.items).toHaveLength(MAX_NOTIFICATION_HISTORY);
    expect(state.unreadCount).toBe(MAX_NOTIFICATION_HISTORY);
    expect(state.items[0].id).toBe("n-54");
    expect(state.items[state.items.length - 1].id).toBe("n-5");

    // Add an expiring notification and verify pruning
    act(() => {
      useNotificationStore.getState().receiveNotification(
        {
          id: "expiring-1",
          app_name: "VORTEX",
          title: "Short lived",
          body: "Expires soon",
          priority: "LOW",
          expires_at_ms: base + 100_000,
          dispatchToIsland: false,
        },
        base + 90_000,
      );
    });
    expect(useNotificationStore.getState().items[0].id).toBe("expiring-1");

    let removed = 0;
    act(() => {
      removed = useNotificationStore.getState().pruneExpired(base + 120_000);
    });
    expect(removed).toBe(1);
    expect(useNotificationStore.getState().items.some((n) => n.id === "expiring-1")).toBe(false);
    expect(formatRelativeTime(base, base + 10_000)).toBe("now");
    expect(formatRelativeTime(base, base + 180_000)).toBe("3m");
  });

  it("renders active preview, scrollable history, status badge, individual dismiss, Clear All, and compact test controls", async () => {
    const dismissSpy = vi.spyOn(notificationService, "dismissNotification").mockResolvedValue(true);
    const clearSpy = vi.spyOn(notificationService, "clearNotifications").mockResolvedValue(2);
    const onDismissEvent = vi.fn();
    const onSimulateEvent = vi.fn();

    act(() => {
      useNotificationStore.getState().receiveNotification({
        id: "hist-1",
        app_name: "System",
        title: "Wi-Fi Disconnected",
        body: "Lost connection to Vortex_5G",
        priority: "HIGH",
        dispatchToIsland: false,
      });
      useNotificationStore.getState().receiveNotification({
        id: "hist-2",
        app_name: "Messages",
        title: "Deployment Complete",
        body: "Release v0.1.0 is live on production",
        priority: "NORMAL",
        dispatchToIsland: false,
      });
    });

    render(
      <NotificationsView
        activeEvent={{
          id: "evt-active",
          dedupeKey: "evt-active",
          priority: "CRITICAL",
          category: "alert",
          title: "Critical Alert",
          subtitle: "Immediate attention required",
          createdAt: Date.now(),
        }}
        queuedCount={1}
        onDismissEvent={onDismissEvent}
        onSimulateEvent={onSimulateEvent}
      />,
    );

    expect(screen.getByTestId("notifications-capture-status")).toHaveTextContent("Local Mode");
    expect(screen.getByTestId("notifications-unread-badge")).toHaveTextContent("2");
    expect(screen.getByTestId("active-notification-preview")).toHaveTextContent("Critical Alert");
    expect(screen.getByTestId("notification-item-hist-1")).toHaveTextContent("Wi-Fi Disconnected");
    expect(screen.getByTestId("notification-item-hist-2")).toHaveTextContent("Deployment Complete");

    // Toggle compact simulated test controls
    expect(screen.queryByTestId("notification-test-controls")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Toggle simulated notification triggers" }));
    expect(screen.getByTestId("notification-test-controls")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "HIGH" }));
    expect(onSimulateEvent).toHaveBeenCalledWith("HIGH");

    // Dismiss individual notification
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification Deployment Complete" }));
    await waitFor(() => {
      expect(screen.queryByTestId("notification-item-hist-2")).not.toBeInTheDocument();
    });
    expect(dismissSpy).toHaveBeenCalledWith("hist-2");

    // Clear All removes remaining items
    fireEvent.click(screen.getByRole("button", { name: "Clear all notifications" }));
    await waitFor(() => {
      expect(useNotificationStore.getState().items).toHaveLength(0);
    });
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it("wakes the island from BUMP/HIDDEN on HIGH and CRITICAL notifications, but not LOW/NORMAL", async () => {
    interactionEngine.resetForTest("HIDDEN", "BUMP");

    // NORMAL notification does not wake hidden island
    act(() => {
      useNotificationStore.getState().receiveNotification({
        id: "normal-1",
        app_name: "VORTEX",
        title: "Routine sync",
        body: "Background sync finished",
        priority: "NORMAL",
      });
    });
    expect(useIslandStore.getState().currentState).toBe("HIDDEN");

    // HIGH notification wakes the island from BUMP/HIDDEN
    await act(async () => {
      useNotificationStore.getState().receiveNotification({
        id: "high-1",
        app_name: "System",
        title: "Battery Critical",
        body: "10% remaining",
        priority: "HIGH",
      });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(useIslandStore.getState().currentState).not.toBe("HIDDEN");
    });
    expect(useEventStore.getState().activeEvent?.title).toBe("Battery Critical");
  });
});
