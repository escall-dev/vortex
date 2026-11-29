import { Download, RefreshCw, RotateCcw, Settings } from "lucide-react";
import { useEffect } from "react";
import {
  ACCENT_PRESETS,
  AUTO_DISMISS_PRESETS,
  SHORTCUT_PRESETS,
  TELEMETRY_INTERVAL_PRESETS,
  type DefaultDockSetting,
  type ReducedMotionSetting,
} from "../../../services/native/settingsService";
import { useSettingsStore } from "../../../stores/useSettingsStore";
import { useUpdaterStore } from "../../../stores/useUpdaterStore";
import { EXPANDED_VIEWS } from "./viewRegistry";

const TOGGLEABLE_MODULES = EXPANDED_VIEWS.filter((v) => v.id !== "settings");

export function SettingsView() {
  const settings = useSettingsStore((s) => s.settings);
  const error = useSettingsStore((s) => s.error);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const toggleModule = useSettingsStore((s) => s.toggleModule);
  const resetSettings = useSettingsStore((s) => s.resetSettings);

  const currentVersion = useUpdaterStore((s) => s.currentVersion);
  const updateStatus = useUpdaterStore((s) => s.status);
  const availableVersion = useUpdaterStore((s) => s.availableVersion);
  const progressPercent = useUpdaterStore((s) => s.progressPercent);
  const updaterError = useUpdaterStore((s) => s.error);
  const loadCurrentVersion = useUpdaterStore((s) => s.loadCurrentVersion);
  const checkForUpdates = useUpdaterStore((s) => s.checkForUpdates);
  const installAndRestart = useUpdaterStore((s) => s.installAndRestart);

  useEffect(() => {
    void loadCurrentVersion();
  }, [loadCurrentVersion]);

  const isBusyUpdating =
    updateStatus === "checking" ||
    updateStatus === "downloading" ||
    updateStatus === "installing";

  return (
    <div
      data-testid="settings-view"
      className="flex h-full w-full flex-col justify-between gap-1.5 pr-1"
    >
      {/* Header Row */}
      <div className="flex shrink-0 items-center justify-between text-[11px]">
        <div className="flex items-center gap-1.5">
          <Settings className="h-3.5 w-3.5" style={{ color: "var(--vortex-accent)" }} />
          <span className="font-medium text-[#8E8E93]">Settings</span>
        </div>
        <button
          type="button"
          onClick={() => void resetSettings()}
          aria-label="Reset settings to defaults"
          className="flex items-center gap-1 rounded-full bg-[#161618] px-2 py-0.5 text-[9px] font-medium text-[#8E8E93] transition-colors hover:bg-white/15 hover:text-white"
        >
          <RotateCcw className="h-2.5 w-2.5" />
          <span>Reset</span>
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="shrink-0 truncate rounded-lg bg-[#3A1616] px-2 py-1 text-[9px] text-[#FF6B6B]"
        >
          {error}
        </p>
      )}

      {/* Compact Scrollable Sections */}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
        {/* Section 1: Appearance */}
        <section
          aria-label="Appearance settings"
          className="flex flex-col gap-2 rounded-2xl bg-[#161618] px-3 py-2"
        >
          <span className="text-[9px] font-semibold uppercase tracking-wider text-[#6E6E73]">
            Appearance
          </span>

          {/* Accent Color Swatches */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-white/90">Accent</span>
            <div className="flex items-center gap-1.5">
              {ACCENT_PRESETS.map((preset) => {
                const active =
                  settings.accentColor.toUpperCase() === preset.hex.toUpperCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    aria-label={`Accent ${preset.name}`}
                    aria-pressed={active}
                    title={preset.name}
                    onClick={() => void updateSettings({ accentColor: preset.hex })}
                    className={`h-4 w-4 rounded-full transition-transform ${
                      active ? "scale-110 ring-2 ring-white ring-offset-1 ring-offset-[#161618]" : "opacity-80 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Default Dock Mode */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-white/90">Default Dock</span>
            <div className="flex items-center gap-1">
              {(["NOTCH", "FLOATING"] as DefaultDockSetting[]).map((mode) => {
                const active = settings.defaultDockMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void updateSettings({ defaultDockMode: mode })}
                    className={`rounded-full px-2 py-0.5 text-[9px] font-medium transition-colors ${
                      active ? "text-black" : "bg-black text-[#8E8E93] hover:text-white"
                    }`}
                    style={active ? { backgroundColor: "var(--vortex-accent)" } : undefined}
                  >
                    {mode === "NOTCH" ? "Notch" : "Floating"}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reduced Motion */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-white/90">Reduced Motion</span>
            <div className="flex items-center gap-1">
              {(["system", "on", "off"] as ReducedMotionSetting[]).map((val) => {
                const active = settings.reducedMotionOverride === val;
                return (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void updateSettings({ reducedMotionOverride: val })}
                    className={`rounded-full px-2 py-0.5 text-[9px] font-medium capitalize transition-colors ${
                      active ? "text-black" : "bg-black text-[#8E8E93] hover:text-white"
                    }`}
                    style={active ? { backgroundColor: "var(--vortex-accent)" } : undefined}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 2: Behavior */}
        <section
          aria-label="Behavior settings"
          className="flex flex-col gap-2 rounded-2xl bg-[#161618] px-3 py-2"
        >
          <span className="text-[9px] font-semibold uppercase tracking-wider text-[#6E6E73]">
            Behavior
          </span>

          {/* Auto-Dismiss Duration */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-white/90">Auto-Dismiss</span>
            <div className="flex items-center gap-1">
              {AUTO_DISMISS_PRESETS.map((opt) => {
                const active = settings.autoDismissMs === opt.ms;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void updateSettings({ autoDismissMs: opt.ms })}
                    className={`rounded-full px-2 py-0.5 text-[9px] font-medium transition-colors ${
                      active ? "text-black" : "bg-black text-[#8E8E93] hover:text-white"
                    }`}
                    style={active ? { backgroundColor: "var(--vortex-accent)" } : undefined}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Telemetry Polling Interval */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-white/90">Telemetry Poll</span>
            <div className="flex items-center gap-1">
              {TELEMETRY_INTERVAL_PRESETS.map((opt) => {
                const active = settings.telemetryIntervalMs === opt.ms;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void updateSettings({ telemetryIntervalMs: opt.ms })}
                    className={`rounded-full px-2 py-0.5 text-[9px] font-medium transition-colors ${
                      active ? "text-black" : "bg-black text-[#8E8E93] hover:text-white"
                    }`}
                    style={active ? { backgroundColor: "var(--vortex-accent)" } : undefined}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Global Shortcut Preset */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-white/90">Shortcut</span>
            <select
              aria-label="Global shortcut preset"
              value={settings.globalShortcut}
              onChange={(e) => void updateSettings({ globalShortcut: e.target.value })}
              className="rounded-lg bg-black px-2 py-0.5 text-[9px] font-medium text-white outline-none"
            >
              {SHORTCUT_PRESETS.map((preset) => (
                <option key={preset} value={preset} className="bg-black text-white">
                  {preset}
                </option>
              ))}
            </select>
          </div>

          {/* Launch at Startup */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-white/90">Launch at Startup</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.launchAtStartup}
              aria-label="Launch at startup"
              onClick={() =>
                void updateSettings({ launchAtStartup: !settings.launchAtStartup })
              }
              className={`relative h-4 w-7 rounded-full transition-colors ${
                settings.launchAtStartup ? "" : "bg-white/20"
              }`}
              style={
                settings.launchAtStartup
                  ? { backgroundColor: "var(--vortex-accent)" }
                  : undefined
              }
            >
              <span
                className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform ${
                  settings.launchAtStartup ? "left-3.5" : "left-0.5"
                }`}
              />
            </button>
          </div>
        </section>

        {/* Section 3: Modules */}
        <section
          aria-label="Module visibility"
          className="flex flex-col gap-1.5 rounded-2xl bg-[#161618] px-3 py-2"
        >
          <span className="text-[9px] font-semibold uppercase tracking-wider text-[#6E6E73]">
            Modules
          </span>
          <div className="flex flex-wrap gap-1">
            {TOGGLEABLE_MODULES.map((mod) => {
              const enabled = settings.enabledModules.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`Toggle ${mod.label} module`}
                  onClick={() => void toggleModule(mod.id)}
                  className={`rounded-full px-2 py-0.5 text-[9px] font-medium transition-colors ${
                    enabled
                      ? "text-black"
                      : "bg-black text-[#6E6E73] hover:text-white"
                  }`}
                  style={enabled ? { backgroundColor: "var(--vortex-accent)" } : undefined}
                >
                  {mod.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 4: Updates */}
        <section
          aria-label="Updates settings"
          className="flex flex-col gap-2 rounded-2xl bg-[#161618] px-3 py-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9px] font-semibold uppercase tracking-wider text-[#6E6E73]">
              Updates
            </span>
            <span
              data-testid="current-app-version"
              className="text-[9px] font-medium text-[#8E8E93]"
            >
              v{currentVersion}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              {updateStatus === "available" && availableVersion && (
                <span className="block truncate text-[10px] font-medium text-white">
                  v{availableVersion} available
                </span>
              )}
              {updateStatus === "up-to-date" && (
                <span className="block truncate text-[10px] text-[#8E8E93]">
                  You&apos;re up to date
                </span>
              )}
              {updateStatus === "checking" && (
                <span className="block truncate text-[10px] text-[#8E8E93]">
                  Checking for updates…
                </span>
              )}
              {updateStatus === "downloading" && (
                <span className="block truncate text-[10px] text-white/90">
                  {progressPercent !== null
                    ? `Downloading… ${progressPercent}%`
                    : "Downloading update…"}
                </span>
              )}
              {updateStatus === "installing" && (
                <span className="block truncate text-[10px] text-white/90">
                  Installing &amp; restarting…
                </span>
              )}
              {updateStatus === "error" && updaterError && (
                <span
                  role="status"
                  className="block truncate text-[10px] text-[#FF9F0A]"
                  title={updaterError}
                >
                  {updaterError}
                </span>
              )}
              {updateStatus === "idle" && (
                <span className="block truncate text-[10px] text-[#8E8E93]">
                  GitHub Releases
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {updateStatus === "available" ? (
                <button
                  type="button"
                  onClick={() => void installAndRestart()}
                  aria-label="Install and Restart"
                  className="flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9px] font-semibold text-black transition-opacity hover:opacity-90"
                  style={{ backgroundColor: "var(--vortex-accent)" }}
                >
                  <Download className="h-2.5 w-2.5" />
                  <span>Install and Restart</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isBusyUpdating}
                  onClick={() => void checkForUpdates({ silent: false })}
                  aria-label="Check for Updates"
                  className="flex items-center gap-1 rounded-full bg-black px-2 py-0.5 text-[9px] font-medium text-white transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-2.5 w-2.5 ${updateStatus === "checking" ? "animate-spin" : ""}`}
                  />
                  <span>Check for Updates</span>
                </button>
              )}
            </div>
          </div>

          {(updateStatus === "downloading" || updateStatus === "installing") && (
            <div
              role="progressbar"
              aria-label="Update download progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPercent ?? 0}
              className="h-1 w-full overflow-hidden rounded-full bg-black"
            >
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${progressPercent ?? 100}%`,
                  backgroundColor: "var(--vortex-accent)",
                }}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
