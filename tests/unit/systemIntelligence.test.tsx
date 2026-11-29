import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { interactionEngine } from "../../src/features/island/engine/interactionEngine";
import { SystemView } from "../../src/features/island/views/SystemView";
import { getDimensionsForView } from "../../src/features/island/views/viewRegistry";
import {
  formatNetworkSpeed,
  type SystemTelemetrySnapshot,
} from "../../src/services/native/systemService";
import { windowService } from "../../src/services/native/windowService";
import { useEventStore } from "../../src/stores/useEventStore";
import { useExpandedViewStore } from "../../src/stores/useExpandedViewStore";
import { useSystemStore } from "../../src/stores/useSystemStore";

function makeSnapshot(
  overrides: Partial<SystemTelemetrySnapshot> = {},
): SystemTelemetrySnapshot {
  return {
    cpu_usage_percent: 34.2,
    ram_used_gb: 5.1,
    ram_total_gb: 8.0,
    ram_usage_percent: 63.8,
    battery_percent: 72,
    has_battery: true,
    is_charging: false,
    power_source: "BATTERY",
    wifi_connected: true,
    wifi_ssid: "Vortex_5G",
    primary_interface: "Wi-Fi",
    upload_bytes_per_sec: 128_000,
    download_bytes_per_sec: 2_621_440,
    internet_reachable: true,
    polling_mode: "ACTIVE",
    polling_interval_ms: 2_000,
    timestamp_ms: 1_700_000_000_000,
    ...overrides,
  };
}

describe("Phase 03 System Intelligence — Store, View & Event Triggers", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    interactionEngine.resetForTest("EXPANDED");
    interactionEngine.setReducedMotionOverride(true);
    useSystemStore.getState()._reset();
  });

  afterEach(() => {
    interactionEngine.dispose();
    useSystemStore.getState()._reset();
  });

  it("registers System view in viewRegistry at 440x230 and resizes when selected", async () => {
    expect(getDimensionsForView("system")).toEqual({ width: 440, height: 230 });

    const resizeSpy = vi.spyOn(windowService, "resizeIsland").mockImplementation(
      async (width, height) => ({
        visible: true,
        always_on_top: true,
        width,
        height,
        top_offset: 0,
      }),
    );

    render(<App />);
    fireEvent.click(screen.getByRole("tab", { name: "Switch to System" }));

    await waitFor(() => {
      expect(useExpandedViewStore.getState().activeViewId).toBe("system");
    });
    expect(resizeSpy).toHaveBeenCalledWith(440, 230);
    expect(await screen.findByTestId("system-view")).toBeInTheDocument();
  });

  it("renders CPU, RAM, Battery, and Network cards with live upload/download speeds", () => {
    useSystemStore.getState().applySnapshot(makeSnapshot());
    render(<SystemView />);

    expect(screen.getByTestId("cpu-value")).toHaveTextContent("34%");
    expect(screen.getByTestId("ram-value")).toHaveTextContent("5.1/ 8.0 GB");
    expect(screen.getByTestId("ram-percent")).toHaveTextContent("64%");
    expect(screen.getByTestId("battery-value")).toHaveTextContent("72%");
    expect(screen.getByTestId("network-name")).toHaveTextContent("Vortex_5G");
    expect(screen.getByTestId("network-status")).toHaveTextContent("Online");
    expect(screen.getByTestId("network-download")).toHaveTextContent("2.5 MB/s");
    expect(screen.getByTestId("network-upload")).toHaveTextContent("125 KB/s");
    expect(formatNetworkSpeed(0)).toBe("0 B/s");
    expect(formatNetworkSpeed(512)).toBe("512 B/s");
    expect(formatNetworkSpeed(1_536)).toBe("1.5 KB/s");
  });

  it("renders AC desktop and offline states gracefully", () => {
    useSystemStore.getState().applySnapshot(
      makeSnapshot({
        has_battery: false,
        battery_percent: null,
        power_source: "AC",
        wifi_connected: false,
        wifi_ssid: null,
        primary_interface: "None",
        internet_reachable: false,
        upload_bytes_per_sec: 0,
        download_bytes_per_sec: 0,
        polling_mode: "LOW_POWER",
      }),
    );
    render(<SystemView />);

    expect(screen.getByTestId("battery-value")).toHaveTextContent("AC Power");
    expect(screen.getByTestId("network-name")).toHaveTextContent("Disconnected");
    expect(screen.getByTestId("network-status")).toHaveTextContent("Offline");
    expect(screen.getByText("LOW POWER")).toBeInTheDocument();
  });

  it("dispatches a HIGH-priority event on low battery (<=20%) and re-arms after charging", async () => {
    const dispatchSpy = vi.spyOn(interactionEngine, "dispatchIslandEvent");

    // Normal battery: no alert
    act(() => {
      useSystemStore.getState().applySnapshot(makeSnapshot({ battery_percent: 40 }));
    });
    expect(dispatchSpy).not.toHaveBeenCalled();

    // Drops to 18% on battery: dispatches HIGH alert once
    act(() => {
      useSystemStore.getState().applySnapshot(makeSnapshot({ battery_percent: 18 }));
    });
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        priority: "HIGH",
        dedupeKey: "system-low-battery",
        title: "Low Battery",
        wakeIfHidden: true,
      }),
    );
    expect(useEventStore.getState().activeEvent?.priority).toBe("HIGH");

    // Subsequent poll at 17%: does not spam duplicate alerts
    act(() => {
      useSystemStore.getState().applySnapshot(makeSnapshot({ battery_percent: 17 }));
    });
    expect(dispatchSpy).toHaveBeenCalledTimes(1);

    // Plugging in re-arms the alert
    act(() => {
      useSystemStore
        .getState()
        .applySnapshot(makeSnapshot({ battery_percent: 19, is_charging: true, power_source: "AC" }));
    });
    expect(useSystemStore.getState().lowBatteryAlerted).toBe(false);

    // Unplugging again at 19% triggers a fresh HIGH alert
    act(() => {
      useSystemStore.getState().applySnapshot(makeSnapshot({ battery_percent: 19 }));
    });
    expect(dispatchSpy).toHaveBeenCalledTimes(2);
  });

  it("dispatches HIGH-priority event on Wi-Fi disconnect and NORMAL on reconnect/switch", () => {
    const dispatchSpy = vi.spyOn(interactionEngine, "dispatchIslandEvent");

    act(() => {
      useSystemStore.getState().handleConnectivityChange({
        kind: "WIFI_DISCONNECTED",
        previous_ssid: "Vortex_5G",
        current_ssid: null,
        primary_interface: "None",
        internet_reachable: false,
        timestamp_ms: 1_700_000_001_000,
      });
    });

    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        priority: "HIGH",
        dedupeKey: "system-network-disconnect",
        title: "Wi-Fi Disconnected",
        wakeIfHidden: true,
      }),
    );
    expect(useEventStore.getState().activeEvent?.title).toBe("Wi-Fi Disconnected");

    act(() => {
      useSystemStore.getState().handleConnectivityChange({
        kind: "WIFI_RECONNECTED",
        previous_ssid: null,
        current_ssid: "Office_6E",
        primary_interface: "Wi-Fi",
        internet_reachable: true,
        timestamp_ms: 1_700_000_005_000,
      });
    });

    expect(dispatchSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        priority: "NORMAL",
        dedupeKey: "system-network-status",
        title: "Wi-Fi Connected",
        subtitle: "Office_6E",
      }),
    );
  });
});
