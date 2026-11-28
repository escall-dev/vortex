# VORTEX Dynamic Island — System Architecture

**Pattern:** Modular Monolithic Desktop Application  
**Framework:** Tauri 2 (`2.13.0`, Rust backend + WebView2/React frontend)

---

## 1. Architectural Layers

1. **Presentation Layer (`src/components/`, `src/app/`, `src/styles/`)**
   - `IslandContainer.tsx`: Renders the `380 × 64 px` (`rounded-[32px]`) dark graphite translucent pill with electric blue/cyan rim glow and Motion entrance.
   - `CompactView.tsx` & `ActivityIndicator.tsx`: Renders VORTEX branding, simulated activity status/bars, and local `HH:MM` clock.
   - Never imports or calls Windows APIs or raw Tauri `invoke` directly.
2. **Application Layer (`src/stores/`, `src/hooks/`, `src/services/`)**
   - `useIslandStore` (Zustand): Holds `visible`, `alwaysOnTop`, `initialized`, and `simulatedActivity`.
   - `useClock` & `useSimulatedActivity`: Automatically pause background `setInterval` timers while `visible === false`.
   - `services/native/windowService.ts`: Typed Tauri `invoke` wrappers with safe non-Tauri fallback for Vitest.
   - `services/events/islandEvents.ts`: Typed `island://visibility-changed` listener with cancellation flag for React 19 StrictMode unmount safety.
3. **Native Integration Layer (`src-tauri/src/`)**
   - Compiled as a desktop `rlib` + `vortex.exe` binary (`src-tauri/Cargo.toml`).
   - Owns all windowing, multi-monitor DPI positioning, system tray, single-instance enforcement, and OS lifecycle.

---

## 2. Backend Module Layout (`src-tauri/src/`)

- `main.rs` / `lib.rs`: Application bootstrap, `tauri-plugin-single-instance` registration (focuses and re-centers existing island on second launch), `IslandState` registration, tray initialization, `WindowEvent::CloseRequested` close-to-tray interception (`api.prevent_close()` + `window_manager::hide`), and `WindowEvent::ScaleFactorChanged` auto-recentering.
- `state/island_state.rs`: `IslandConfig` (`width: 380.0`, `height: 64.0`, `top_offset: 12.0`), mutex-protected `IslandRuntimeState`, and serializable `IslandStatus`.
- `services/positioning.rs`: Pure `calculate_top_center_position` function with DPI scaling and monitor-bounds clamping + `position_island_top_center` using `primary_monitor()` (falling back to `current_monitor()`).
- `services/window_manager.rs`: Centralized `show`, `hide`, `toggle`, `is_visible`, `recenter`, `open_and_focus`, and `get_status`, emitting `island://visibility-changed`.
- `services/tray.rs`: System tray icon (`"VORTEX Dynamic Island"`) and menu (`Open VORTEX`, `Show Island`, `Hide Island`, separator, `Exit VORTEX`), plus left-click visibility toggle.
- `commands/window.rs`: Typed `#[tauri::command]` endpoints delegating to `window_manager`.

---

## 3. IPC Contract (Phase 01)

### Commands (Frontend -> Rust)
- `show_island() -> Result<(), String>`
- `hide_island() -> Result<(), String>`
- `toggle_island() -> Result<bool, String>`
- `get_island_visibility() -> Result<bool, String>`
- `recenter_island() -> Result<(), String>`
- `get_island_status() -> Result<IslandStatus, String>`

### Events (Rust -> Frontend)
- `island://visibility-changed` — payload `{ visible: boolean, always_on_top: boolean }`

---

## 4. Architecture Diagrams

- [System Architecture](diagrams/system-architecture.mmd)
- [Island State Machine](diagrams/island-state-machine.mmd)
- [Event Flow](diagrams/event-flow.mmd)
- [Native Integration Boundaries](diagrams/native-boundaries.mmd)
