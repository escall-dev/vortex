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

## ADR-007: Centralized 6-State Interaction Engine & Separated Zustand Stores
- **Status:** Accepted & Verified (Phase 02)
- **Context:** Phase 02 introduces overlapping animations, event priorities, auto-dismissal timers, pinning, and keyboard triggers. Allowing React components to mutate presentation state directly would create conflicting transitions and timer leaks.
- **Decision:** Implement a pure validated 6-state machine (`islandStateMachine.ts`), deterministic priority/dedup/expiration event coordinator (`eventCoordinator.ts`), and timer controller (`transitionController.ts`) behind a single `interactionEngine` facade, backed by three focused Zustand stores (`useIslandStore`, `useEventStore`, `useInteractionStore`).
- **Consequences:** All transitions are validated and auditable, invalid transitions are rejected, and `CRITICAL` events are never silently dropped.

## ADR-008: Dynamic Native Window Resizing (`380×64` Compact ↔ `440×176` Expanded)
- **Status:** Accepted & Verified (Phase 02)
- **Context:** Keeping a permanently large transparent window on Windows 11 intercepts mouse clicks on underlying desktop apps even when the island is compact.
- **Decision:** Expose a centralized `resize_island(width, height)` Tauri command in `window_manager.rs` with strict bounds validation (`240–720 × 48–400`), updating runtime dimensions and re-centering the window at top-center (`12px` offset) using the primary monitor's scale factor.
- **Consequences:** Desktop clicks below the compact pill remain unobstructed while Expanded view gets a clean `440 × 176 px` interactive surface.

## ADR-009: Native Global Shortcut via `tauri-plugin-global-shortcut` (`Ctrl+Shift+V`)
- **Status:** Accepted & Verified (Phase 02)
- **Context:** A focus-only React `keydown` listener cannot wake VORTEX when hidden or unfocused. `Alt+Space` conflicts with the native Windows window menu.
- **Decision:** Add `tauri-plugin-global-shortcut = "2"` in Rust (`src-tauri/src/services/shortcut.rs`), register `Ctrl+Shift+V` gracefully (logging a warning rather than panicking if already claimed), and emit `island://shortcut-triggered` to the centralized `interactionEngine`.
- **Consequences:** True OS-level shortcut toggling without bypassing the frontend state machine.


## ADR-010: Windows `UserNotificationListener` Feasibility & Unpackaged Fallback (Phase 05)
- **Status:** Accepted & Verified (Phase 05)
- **Context:** Windows 11 exposes external toast notification capture via WinRT `Windows.UI.Notifications.Management.UserNotificationListener`. However, Microsoft restricts `UserNotificationListener::Current()` / `RequestAccessAsync()` to apps with Windows package identity (MSIX / sparse package manifest); unpackaged Win32 executables receive `APPMODEL_ERROR_NO_PACKAGE` (`0x80073D54`) or `Denied`/`Unspecified`.
- **Decision:** Implement real WinRT `UserNotificationListener` probing and `NotificationChanged` listener wiring in `src-tauri/src/services/notifications.rs` using existing `windows` 0.62 features (`UI_Notifications`, `UI_Notifications_Management`, `ApplicationModel`, `Foundation_Collections`). When Windows grants `Allowed` (packaged builds), capture live toasts (`app_name`, `title`, `body`, `timestamp`) and emit `notification://received`. When unpackaged builds lack MSIX package identity or access is denied, log cleanly without crashing, report `LOCAL_FALLBACK` status to the UI, and route internal VORTEX & system telemetry notifications through the exact same bounded (50-item) typed notification pipeline.
- **Consequences:** Zero crashes on unpackaged debug/dev builds, clear UI status indicator (`Windows Live` vs `Local Mode`), and automatic activation of external Windows toast capture once MSIX packaging or sparse package identity is added in a future release phase.

## ADR-011: Release Binary Optimization & MinGW `.rsrc` Manifest Merge Warning (Phase 08)
- **Status:** Accepted & Verified (Phase 08)
- **Context:**
  1. Unstripped debug binaries (`src-tauri/target/debug/vortex.exe`) reached **253.37 MB** due to debug symbols and unoptimized `windows` 0.62 + `tauri` codegen.
  2. When building with `stable-x86_64-pc-windows-gnu` (MinGW-w64 `ld.exe`), `tauri-build` compiles `libresource.a` with the Tauri Win32 XML manifest (`RT_MANIFEST`), which causes GNU `ld.exe` to emit a non-fatal warning: `.rsrc merge failure: multiple non-default manifests`.
- **Decision:**
  1. Add `[profile.release]` in `src-tauri/Cargo.toml` with `strip = true`, `opt-level = "z"`, `lto = true`, `codegen-units = 1`, and `panic = "abort"`, and remove unused `windows` crate feature `Win32_System_Com_StructuredStorage`.
  2. Document and retain the working `stable-x86_64-pc-windows-gnu` build pipeline rather than stripping `tauri-build`'s embedded manifest (which would break DPI awareness and Common Controls v6 theming on Windows 11). The warning is a known GNU `ld.exe` `.rsrc` section merge quirk when linking multiple object archives containing `RT_MANIFEST` resources; the resulting PE binary embeds the Tauri manifest cleanly and passes all runtime checks. Switching to `stable-x86_64-pc-windows-msvc` (`link.exe`) eliminates the warning automatically in CI/release environments with Visual Studio Build Tools installed.
- **Consequences:** Release executable size dropped from **253.37 MB** (debug) to **3.36 MB** (release) — a **98.67% reduction**, well below the 15 MB target — with zero runtime regressions.
