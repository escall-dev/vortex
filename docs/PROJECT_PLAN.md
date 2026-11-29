# VORTEX Dynamic Island — Project Plan

**Project Code:** VORTEX  
**Product Name:** VORTEX Dynamic Island  
**Target Platform:** Windows 11 (x64)  
**Primary Hardware:** Lenovo IdeaPad Slim 3 (AMD Ryzen 5 5625U, 8 GB RAM, 512 GB SSD)  
**Version:** 0.1.0  

---

## 1. Development Roadmap

| Phase | Name | Primary Deliverable | Status |
| :--- | :--- | :--- | :--- |
| 00 | Foundation | Environment, repository, toolchain, and documentation | Completed |
| 01 | Island Core | Floating window, top-center positioning, compact UI, window manager, system tray | Completed (Git Checkpoint Recorded) |
| 02 | Interaction Engine | Explicit state machine, animations, event coordinator, shortcut, pinning, auto-dismiss | Implemented (Pending Human Visual Sign-Off) |
| 03 | System Intelligence | CPU, RAM, battery, and network monitoring | Planned |
| 04 | Media Integration | Windows GSMTC media controls and album art | Planned |
| 05 | Notification Center | Application and external notifications with priority queue | Planned |
| 06 | Quick Actions | Volume, brightness, microphone mute, settings shortcuts | Planned |
| 07 | Personalization | Settings UI, theme customization, module toggles, persistence | Planned |
| 08 | Optimization | Profiling, memory tuning (<100 MB idle, <1% CPU), reliability | Planned |
| 09 | Release | Production build, Windows installer, icon, startup integration | Planned |

---

## 2. Phase 00: Foundation and Project Initialization

### Tasks
- **00.01 Environment Audit:** Verified Windows 11 Home Single Language (Build 26300), Lenovo 82XM, AMD Ryzen 5 5625U, 5.84 GB usable RAM, 174.04 GB free storage, Node `v24.13.1`, npm `11.8.0`, Git `2.52.0`, WebView2 `158.0.4370.45`. Installed Rust `1.100.1` (`stable-x86_64-pc-windows-gnu`) and WinLibs GCC `16.2.0` after VS 2022 Build Tools failed with `ShellExecute 1602` under non-admin UAC.
- **00.02 Project Initialization:** Initialized Tauri 2 (`2.13.0`), React (`19.3.1`), TypeScript (`5.9.3`), Vite (`8.4.0`), Tailwind CSS (`4.3.5`), Motion (`12.43.0`), Zustand (`5.1.0`), and Rust backend.
- **00.03 Documentation Creation:** Created `PROJECT_PLAN.md`, `PRODUCT_SPECIFICATION.md`, `ARCHITECTURE.md`, `TECHNICAL_DECISIONS.md`, `IMPLEMENTATION_STATUS.md`, and `DEVELOPMENT_GUIDELINES.md`.
- **00.04 Architecture Diagrams:** Created Mermaid diagrams (`system-architecture.mmd`, `island-state-machine.mmd`, `event-flow.mmd`, `native-boundaries.mmd`).
- **00.05 Configuration Validation:** Validated npm dependencies, TypeScript strict config, Vite build, Vitest unit tests, Cargo unit tests, `cargo check`, Tauri build, and Git repository.

### Acceptance Criteria
- [x] Environment audit completed and functional build toolchain installed.
- [x] Repository initialized with `.gitignore`.
- [x] Tauri 2 + React + TypeScript + Vite + Tailwind CSS + Motion + Zustand scaffolded.
- [x] Core documentation and Mermaid diagrams created and validated.

---

## 3. Phase 01: Island Core

### Tasks
- **01.01 Application Shell:** Functional React entry point (`src/main.tsx`, `src/app/App.tsx`), TypeScript strict mode, Vite integration, Tauri 2 initialization, organized `src/` and `src-tauri/src/` structure.
- **01.02 Floating Window:** `380x64 px`, `32px` border radius, `12px` top offset, `transparent: true`, `decorations: false`, `shadow: false`, `alwaysOnTop: true`, `resizable: false`, `skipTaskbar: true`.
- **01.03 Window Positioning:** Reusable Rust positioning service (`src-tauri/src/services/positioning.rs`) placing island at primary display horizontal top-center with `12px` top offset, scale-factor awareness, `ScaleFactorChanged` handling, and off-screen clamping.
- **01.04 Compact Interface:** Dark graphite translucent pill (`bg-[#0a0d14]/92`), electric blue/cyan accents, subtle border and glow, VORTEX branding, simulated activity indicator (`ActivityIndicator.tsx`), current time (`useClock.ts`), and compact visual status (`CompactView.tsx`).
- **01.05 Window Management:** Centralized Rust window manager (`src-tauri/src/services/window_manager.rs`) with `show`, `hide`, `toggle`, `is_visible`, `recenter`, `open_and_focus`, `get_status` exposed via typed commands (`src-tauri/src/commands/window.rs`).
- **01.06 System Tray:** Windows system tray (`src-tauri/src/services/tray.rs`) with `Open VORTEX`, `Show Island`, `Hide Island`, `Exit VORTEX`, left-click toggle, `tauri-plugin-single-instance`, and clean `app.exit(0)` shutdown.
- **01.07 Application Lifecycle:** Safe tray/window setup, `CloseRequested` -> `prevent_close()` + `hide()`, `ScaleFactorChanged` -> `recenter()`, StrictMode-safe event subscription cleanup.
- **01.08 Code Quality:** Strict TypeScript, clean frontend/backend separation, frontend + Rust unit tests, zero unnecessary dependencies.

### Strict Phase 01 Scope Exclusion
Phase 01 explicitly excludes real GSMTC media integration, CPU/RAM/battery/Wi-Fi monitoring, external notification capture, volume/brightness controls, and the full Phase 02 6-state animation state machine.

### Acceptance Criteria
- [x] Windows application launches cleanly (`vortex.exe`, ~43.3 MB working set).
- [ ] Transparent floating island visually inspected by user (`transparent: true` + `shadow: false` + `DwmExtendedFrame == WindowRect` verified programmatically; human visual check pending).
- [x] Island positions at horizontal top-center (`Rect=(770,12,1150,76)` on 1920x1080 @ 100% DPI).
- [x] Compact interface implemented with VORTEX visual identity and simulated activity only.
- [x] Centralized window management commands and `WM_CLOSE` hide behavior verified.
- [ ] System tray menu interactions visually clicked by user (`tray_icon_app` Win32 window and `tauri-plugin-single-instance` verified programmatically; interactive tray menu clicks and tray Exit click pending human check).
- [x] Automated checks (npm, TypeScript, Vitest, Vite build, Cargo tests, Cargo check, Tauri debug build) pass.
- [x] Phase 01 documentation and report completed (`docs/PHASE_01_REPORT.md`).
