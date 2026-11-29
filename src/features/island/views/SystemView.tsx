import {
  ArrowDown,
  ArrowUp,
  Battery,
  BatteryCharging,
  BatteryLow,
  Cpu,
  MemoryStick,
  Plug,
  Wifi,
  WifiOff,
} from "lucide-react";
import { formatNetworkSpeed } from "../../../services/native/systemService";
import { LOW_BATTERY_THRESHOLD_PERCENT, useSystemStore } from "../../../stores/useSystemStore";

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

export function SystemView() {
  const snapshot = useSystemStore((state) => state.snapshot);

  const cpuPct = clampPercent(snapshot?.cpu_usage_percent ?? 0);
  const ramPct = clampPercent(snapshot?.ram_usage_percent ?? 0);
  const ramUsed = snapshot?.ram_used_gb ?? 0;
  const ramTotal = snapshot?.ram_total_gb ?? 0;

  const hasBattery = snapshot?.has_battery ?? false;
  const batteryPct = snapshot?.battery_percent ?? null;
  const isCharging = snapshot?.is_charging ?? false;
  const powerSource = snapshot?.power_source ?? "UNKNOWN";
  const isLowBattery =
    hasBattery &&
    !isCharging &&
    batteryPct !== null &&
    batteryPct <= LOW_BATTERY_THRESHOLD_PERCENT;

  const wifiConnected = snapshot?.wifi_connected ?? false;
  const ssid = snapshot?.wifi_ssid ?? null;
  const primaryInterface = snapshot?.primary_interface ?? "None";
  const internetReachable = snapshot?.internet_reachable ?? false;
  const uploadSpeed = formatNetworkSpeed(snapshot?.upload_bytes_per_sec ?? 0);
  const downloadSpeed = formatNetworkSpeed(snapshot?.download_bytes_per_sec ?? 0);

  const pollingLabel =
    snapshot?.polling_mode === "LOW_POWER"
      ? "LOW POWER"
      : snapshot?.polling_mode === "PAUSED"
        ? "PAUSED"
        : `LIVE · ${Math.round((snapshot?.polling_interval_ms ?? 2000) / 1000)}s`;

  const batteryLabel = hasBattery
    ? batteryPct !== null
      ? `${batteryPct}%`
      : "--%"
    : "AC Power";

  const batterySubtitle = hasBattery
    ? isCharging
      ? "Charging · AC"
      : powerSource === "AC"
        ? "Plugged in"
        : isLowBattery
          ? "Low · Battery"
          : "On Battery"
    : powerSource === "AC"
      ? "Desktop · AC"
      : "No Battery";

  const networkTitle = wifiConnected
    ? ssid ?? primaryInterface
    : internetReachable
      ? primaryInterface
      : "Disconnected";

  return (
    <div
      data-testid="system-view"
      className="flex h-full w-full flex-col justify-between gap-2 pr-1"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#8E8E93]">System</span>
        <span className="flex items-center gap-1.5 text-[10px] font-medium text-[#6E6E73]">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              snapshot ? "bg-[#F58220]" : "bg-white/25"
            }`}
          />
          {pollingLabel}
        </span>
      </div>

      {/* 2x2 Dark Charcoal Metric Cards */}
      <div className="grid flex-1 grid-cols-2 grid-rows-2 gap-2">
        {/* CPU Card */}
        <div
          data-testid="system-card-cpu"
          className="flex flex-col justify-between rounded-2xl bg-[#161618] px-3 py-2"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-[#F58220]" />
              <span className="text-[11px] font-semibold text-white">CPU</span>
            </div>
            <span className="text-[10px] text-[#6E6E73]">Load</span>
          </div>

          <div className="flex items-baseline justify-between">
            <span
              data-testid="cpu-value"
              className={`text-[18px] font-light tabular-nums tracking-tight ${
                cpuPct >= 80 ? "text-[#F58220]" : "text-white"
              }`}
            >
              {cpuPct.toFixed(0)}%
            </span>
            <span className="text-[10px] text-[#8E8E93]">
              {cpuPct >= 80 ? "High" : "Normal"}
            </span>
          </div>

          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[var(--vortex-accent)] transition-all duration-300"
              style={{ width: `${cpuPct}%` }}
            />
          </div>
        </div>

        {/* RAM Card */}
        <div
          data-testid="system-card-ram"
          className="flex flex-col justify-between rounded-2xl bg-[#161618] px-3 py-2"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <MemoryStick className="h-3.5 w-3.5 text-[#F58220]" />
              <span className="text-[11px] font-semibold text-white">RAM</span>
            </div>
            <span data-testid="ram-percent" className="text-[10px] tabular-nums text-[#8E8E93]">
              {ramPct.toFixed(0)}%
            </span>
          </div>

          <div className="flex items-baseline justify-between">
            <span
              data-testid="ram-value"
              className="text-[16px] font-light tabular-nums tracking-tight text-white"
            >
              {ramUsed.toFixed(1)}
              <span className="ml-0.5 text-[11px] text-[#8E8E93]">
                / {ramTotal.toFixed(1)} GB
              </span>
            </span>
          </div>

          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[#F58220] transition-all duration-300"
              style={{ width: `${ramPct}%` }}
            />
          </div>
        </div>

        {/* Battery Card */}
        <div
          data-testid="system-card-battery"
          className="flex flex-col justify-between rounded-2xl bg-[#161618] px-3 py-2"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {!hasBattery ? (
                <Plug className="h-3.5 w-3.5 text-[#F58220]" />
              ) : isCharging ? (
                <BatteryCharging className="h-3.5 w-3.5 text-[#F58220]" />
              ) : isLowBattery ? (
                <BatteryLow className="h-3.5 w-3.5 text-[#F58220]" />
              ) : (
                <Battery className="h-3.5 w-3.5 text-[#F58220]" />
              )}
              <span className="text-[11px] font-semibold text-white">Battery</span>
            </div>
            <span className="text-[10px] text-[#8E8E93]">{batterySubtitle}</span>
          </div>

          <div className="flex items-baseline justify-between">
            <span
              data-testid="battery-value"
              className={`text-[18px] font-light tabular-nums tracking-tight ${
                isLowBattery ? "text-[#F58220]" : "text-white"
              }`}
            >
              {batteryLabel}
            </span>
          </div>

          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[#F58220] transition-all duration-300"
              style={{ width: `${hasBattery ? clampPercent(batteryPct ?? 0) : 100}%` }}
            />
          </div>
        </div>

        {/* Network Card */}
        <div
          data-testid="system-card-network"
          className="flex flex-col justify-between rounded-2xl bg-[#161618] px-3 py-2"
        >
          <div className="flex items-center justify-between gap-1">
            <div className="flex min-w-0 items-center gap-1.5">
              {wifiConnected || internetReachable ? (
                <Wifi className="h-3.5 w-3.5 shrink-0 text-[#F58220]" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />
              )}
              <span
                data-testid="network-name"
                title={networkTitle}
                className="truncate text-[11px] font-semibold text-white"
              >
                {networkTitle}
              </span>
            </div>
            <span
              data-testid="network-status"
              className={`shrink-0 text-[9px] font-medium ${
                internetReachable ? "text-[#F58220]" : "text-[#8E8E93]"
              }`}
            >
              {internetReachable ? "Online" : "Offline"}
            </span>
          </div>

          <div className="flex items-center justify-between gap-1 text-[10px] tabular-nums">
            <span
              data-testid="network-download"
              className="flex items-center gap-0.5 text-white"
            >
              <ArrowDown className="h-3 w-3 text-[#F58220]" />
              {downloadSpeed}
            </span>
            <span
              data-testid="network-upload"
              className="flex items-center gap-0.5 text-[#8E8E93]"
            >
              <ArrowUp className="h-3 w-3 text-white/60" />
              {uploadSpeed}
            </span>
          </div>

          <div className="truncate text-[9px] text-[#6E6E73]" title={primaryInterface}>
            {primaryInterface}
          </div>
        </div>
      </div>
    </div>
  );
}
