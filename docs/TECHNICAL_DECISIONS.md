# VORTEX Dynamic Island — Technical Decisions

This document records key architectural and engineering decisions for VORTEX Dynamic Island.

---

## ADR-001: Tauri 2 + React + TypeScript + Rust Modular Monolith
- **Status:** Accepted
- **Context:** Target hardware has 8 GB RAM (Lenovo IdeaPad Slim 3). Electron bundles Chromium per app, increasing memory footprint.
- **Decision:** Use Tauri 2 (system WebView2 on Windows 11) with React 19, TypeScript (`strict: true`), Vite, Tailwind CSS, Motion for React, Zustand, and a modular Rust backend.
- **Consequences:** Measured debug idle working set is ~43.3 MB, well under the 100 MB target, with clear typed IPC boundaries.

## ADR-002: Tailwind CSS v4 with Vite Plugin
- **Status:** Accepted
- **Context:** Rapid, zero-runtime utility styling for dark-graphite translucent surfaces and responsive pill layout.
- **Decision:** Use Tailwind CSS v4 (`@tailwindcss/vite`) with base rules in `src/styles/index.css`.
- **Consequences:** Compact CSS bundle (`18.56 kB` / `4.14 kB` gzipped), no PostCSS boilerplate required.

## ADR-003: Transparent Borderless Window Configuration on Windows 11
- **Status:** Accepted & Verified
- **Context:** Windows 11 applies native drop shadows and rectangular borders by default if `shadow` is left enabled, causing visible artifacts around a `32px` rounded pill.
- **Decision:** Configure the `"island"` window with `transparent: true`, `decorations: false`, `shadow: false`, `resizable: false`, `maximizable: false`, `minimizable: false`, `alwaysOnTop: true`, `skipTaskbar: true`, and `visible: false` at launch, combined with `background: transparent !important` on `html, body, #root`.
- **Consequences:** Live Win32 verification confirmed `WindowRect == DwmExtendedFrame == (770,12)-(1150,76)` (`380x64`) with `WS_EX_TOPMOST` active and zero top-left startup flash.

## ADR-004: Centralized Rust Window Manager & Pure Positioning Math
- **Status:** Accepted & Verified
- **Context:** Scattering window positioning/visibility calls across React components causes race conditions, duplicate positioning logic, and difficulty testing DPI edge cases.
- **Decision:** Centralize all window operations in `src-tauri/src/services/window_manager.rs` and isolate coordinate calculation into a pure, unit-tested function in `src-tauri/src/services/positioning.rs` that converts logical dimensions (`380x64`, `12px` top offset) using the monitor's scale factor and clamps coordinates within monitor bounds.
- **Consequences:** All 6 Rust positioning unit tests pass across 100%, 125%, 150%, 200% DPI scales, negative origins, and small-screen clamping.

## ADR-005: Single-Instance Enforcement & Close-to-Tray Lifecycle
- **Status:** Accepted & Verified
- **Context:** A background desktop companion must not spawn duplicate floating islands or accidentally terminate when Alt+F4 / close is triggered on the overlay.
- **Decision:** Use `tauri-plugin-single-instance` (focusing/showing the existing island on second launch) and intercept `WindowEvent::CloseRequested` to hide the island instead of closing, reserving full shutdown for the tray's `Exit VORTEX` menu item (`app.exit(0)`).
- **Consequences:** Verified on Windows 11: second launch exits cleanly keeping process count at `1`, and `WM_CLOSE` hides the window while keeping the background process alive.

## ADR-006: Windows GNU Toolchain (`stable-x86_64-pc-windows-gnu`) & `rlib`-Only Crate Type
- **Status:** Accepted (Phase 01 Environment Adaptation)
- **Context:** Installing `Microsoft.VisualStudio.2022.BuildTools` via `winget` failed with `ShellExecute installer failed: 1602` because the execution environment runs non-elevated (`IsAdmin: False`) and could not complete UAC elevation. Additionally, linking a default `cdylib` (`vortex_lib.dll`) with MinGW `ld.exe` exceeded PE/COFF's 65,535 export ordinal limit (`error: export ordinal too large: 92765`).
- **Decision:** Install `BrechtSanders.WinLibs.POSIX.UCRT` (GCC 16.2.0 / MinGW-w64) via `winget` in user space, switch Rust's default toolchain to `stable-x86_64-pc-windows-gnu`, and configure `src-tauri/Cargo.toml` `[lib]` with `crate-type = ["rlib"]` (removing unused mobile `staticlib`/`cdylib` targets).
- **Consequences:** Rust unit tests, `cargo check`, and `npx tauri build --debug --no-bundle` compile and link cleanly on Windows 11 without requiring admin privileges. If MSVC is preferred later, installing VS 2022 Build Tools from an elevated shell allows switching back to `stable-x86_64-pc-windows-msvc` without code changes.
