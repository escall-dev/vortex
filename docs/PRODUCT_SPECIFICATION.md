# VORTEX Dynamic Island — Product Specification

**Version:** 1.0.0  
**Target Platform:** Windows 11 (x64)  
**Primary Device:** Lenovo IdeaPad Slim 3 (AMD Ryzen 5 5625U, 8 GB RAM, 512 GB SSD)

---

## 1. Product Overview

VORTEX Dynamic Island is a lightweight, local-only Windows 11 desktop companion inspired by Apple's Dynamic Island. It surfaces contextual status, media controls, connectivity, notifications, and quick actions through a floating pill anchored at the top center of the desktop without requiring cloud services or user accounts.

Because the primary target machine has 8 GB RAM, VORTEX prioritizes low idle CPU (<1% target) and low idle memory (<100 MB target) usage, suspending UI work when hidden.

---

## 2. Visual Identity

- **Surface:** Deep black / dark graphite translucent glass (`#0a0d14` / `#101520` tones)
- **Accents:** Electric blue (`#3b82f6`) and cyan (`#22d3ee`)
- **Shape:** Rounded pill container (`380px` width × `64px` height, `32px` border radius in Compact Phase 01)
- **Chrome:** Subtle inner highlight, crisp hairline border, controlled ambient glow, no native title bar, no OS window shadow, no taskbar button
- **Typography:** Clean geometric sans-serif with `tabular-nums` for clocks and telemetry

---

## 3. Phase 01 Compact Interface Specification

In Phase 01, the compact island displays:
1. **VORTEX Branding:** Minimal geometric emblem + `VORTEX` wordmark on the left.
2. **Activity Indicator & Compact Status:** Animated electric-blue/cyan activity bars with a simulated status label (`STANDBY`, `READY`, `SYNCED`) in the center.
3. **Current Time:** Local `HH:MM` clock on the right, updating only while the island is visible.

All activity data in Phase 01 is simulated. Real OS/hardware integrations are deferred to Phases 03–06.

---

## 4. Window & Tray Behavior (Phase 01)

- **Startup:** Launches visible at horizontal top-center (`12px` top offset) on the primary monitor, hidden from Windows Taskbar and Alt+Tab (`skipTaskbar: true`), always-on-top, fixed position (non-draggable).
- **System Tray:** Persistent tray icon with menu items:
  - `Open VORTEX` (shows, focuses, and re-centers the island)
  - `Show Island` (shows and re-centers the island)
  - `Hide Island` (hides the island while keeping the app active in tray)
  - `Exit VORTEX` (cleanly terminates the application)
- **Single Instance:** Launching VORTEX while an instance is already running activates and re-centers the existing island instead of opening a second process.

---

## 5. Planned Functional Modules (Phases 02–09)

- **Phase 02 — Interaction Engine:** Explicit 6-state machine (`HIDDEN`, `APPEARING`, `COMPACT`, `EXPANDED`, `PINNED`, `DISMISSING`), event priority queue, keyboard shortcuts, pinning, auto-dismissal.
- **Phase 03 — System Intelligence:** CPU, RAM, battery, charging state, Wi-Fi/network speed.
- **Phase 04 — Media Integration:** Windows GSMTC session detection, artwork, playback controls.
- **Phase 05 — Notification Center:** Application & system notification queue and history.
- **Phase 06 — Quick Actions:** Volume, brightness, microphone mute, Windows Settings shortcuts.
- **Phase 07–09 — Personalization, Optimization & Release:** Persistent settings, profiling, installer.
