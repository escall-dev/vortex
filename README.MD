# VORTEX Dynamic Island

A lightweight, native Windows 11 Dynamic Island desktop companion built with **Tauri 2**, **Rust (Win32 / WinRT)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **Motion**, and **Zustand**.

Designed for smooth 60 FPS animations and minimal resource consumption on 8 GB RAM laptops (**3.36 MB** standalone executable, **1.37 MB** NSIS installer, **0.36 s** startup, **31.30 MB** idle RAM, **0.065%** idle CPU in Bump mode).

---

## Features

- **Notch, Floating & Bump Docking:** Flush top-edge `NOTCH` mode (`y = 0`) with inverted SVG ears, downward pointer drag (`> 28 px`) to detach into `FLOATING` mode, upward snap (`<= 18 px`) back to `NOTCH`, and a slim `120 × 8 px` `BUMP` indicator when hidden.
- **Live System Intelligence (Win32):** Real-time CPU load, RAM usage (GB & %), battery/AC charging status, Wi-Fi SSID, primary interface, live upload/download speeds, internet reachability, and automatic `HIGH`-priority low-battery & disconnect alerts.
- **Event-Driven Windows Media Controls (WinRT GSMTC):** Live track metadata, cached base64 album artwork, smooth timeline interpolation, scrubbing, and Previous / Play-Pause / Next transport controls.
- **Notification Center:** Bounded 50-item notification history with priority badges (`CRITICAL`, `HIGH`, `NORMAL`, `LOW`), expiration pruning, individual dismissal, Clear All, and WinRT `UserNotificationListener` probing with safe local fallback on unpackaged builds.
- **Real Windows Audio Control (WASAPI):** Live master volume slider, mute toggle, percentage readout, and active playback device name via `IAudioEndpointVolume`.
- **Local AI Usage Tracker (Antigravity):** Incremental byte-offset JSONL parser reading local Antigravity transcripts (`~/.gemini/antigravity/brain`) for active tokens today, 5-hour & 7-day rolling windows, cache reads, and reset estimates — zero API keys or network calls.
- **Real Windows Clipboard History:** Zero-polling Win32 `AddClipboardFormatListener` capturing Text, Links, Hex Colors, and Images (with downscaled BMP preview thumbnails), deduplication, 50-item cap, pinned preservation, click-to-copy, and JSON persistence.
- **Timer, Stopwatch & Calendar:** Interactive countdown timer, millisecond stopwatch, and live monthly calendar.
- **Personalization & Settings:** Persistent atomic JSON settings (`settings.json`), 4 accent presets (Warm Orange, Electric Cyan, Emerald, Violet), reduced motion override, configurable auto-dismiss & telemetry interval, module visibility toggles, dynamic global shortcut presets with rollback, Windows `HKCU\...\Run` startup toggle, and System Tray `Open Settings`.

---

## Keyboard Shortcuts & Controls

| Action | Shortcut / Gesture |
| :--- | :--- |
| Toggle Island (Show / Hide to Bump) | `Ctrl+Shift+V` *(configurable in Settings)* |
| Expand Compact Notch | Click compact pill |
| Collapse Expanded View | `Escape` or click top drag bar |
| Detach Notch to Floating | Drag downward `> 28 px` |
| Snap Floating Back to Notch | Drag upward within `18 px` of top edge |
| Switch Expanded Views | Mouse wheel or right-edge dot rail |
| Open Settings / Exit | Right-click VORTEX System Tray icon |

---

## System Requirements

- **OS:** Windows 11 (64-bit) with WebView2 Runtime (pre-installed on Windows 11)
- **RAM:** 8 GB recommended (uses ~31–40 MB working set)
- **Disk:** < 10 MB installed

---

## Installation

1. Download or build `VORTEX Dynamic Island_1.0.0_x64-setup.exe` from `src-tauri/target/release/bundle/nsis/`.
2. Run the setup executable (per-user install — no administrator privileges required).
3. Launch **VORTEX Dynamic Island** from the Start Menu.
4. Uninstall cleanly anytime via **Windows Settings → Apps → Installed apps**.

---

## Local Development & Build

### Prerequisites
- Node.js 20+ & npm
- Rust toolchain (`stable-x86_64-pc-windows-gnu` or `stable-x86_64-pc-windows-msvc`)

### Commands
```powershell
# Install frontend dependencies
npm install

# Run in development mode
npm run tauri dev

# Validate TypeScript, Vitest, Vite, and Rust
npm run typecheck
npm test
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml

# Build production release executable & Windows NSIS installer
npx tauri build
```

---

## Documentation

- [Implementation Status](docs/IMPLEMENTATION_STATUS.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Technical Decisions (ADR-001 – ADR-011)](docs/TECHNICAL_DECISIONS.md)
- [Phase Reports](docs/PHASE_09_REPORT.md)
