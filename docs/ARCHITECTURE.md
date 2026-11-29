# VORTEX Dynamic Island — System Architecture

**Pattern:** Modular Monolithic Desktop Application  
**Framework:** Tauri 2 (`2.13.0`, Rust backend + WebView2/React frontend)

---

## 1. Architectural Layers

1. **Presentation Layer (`src/components/`, `src/features/island/components/`, `src/app/`, `src/styles/`)**
   - `IslandContainer.tsx`: Renders the floating pill (`380 × 64 px` Compact / `440 × 176 px` Expanded), Motion for React state variants, reduced-motion support, and hover/focus interaction hooks.
   - `CompactView.tsx` & `ActivityIndicator.tsx`: Click-to-expand compact bar with VORTEX branding, simulated activity status, active event title preview, pin indicator, and local `HH:MM` clock.
   - `ExpandedView.tsx`, `IslandControls.tsx`, `EventPresentation.tsx`: Expanded surface with Pin/Unpin, Collapse, priority-badged event presentation, queue counter, and simulated event triggers.
   - Components never mutate the state machine or invoke Windows/Tauri APIs directly; all actions route through `interactionEngine`.

2. **Interaction Engine & Application Layer (`src/features/island/`, `src/stores/`, `src/services/`)**
   - **State Machine (`engine/islandStateMachine.ts`):** Pure, validated 6-state machine (`HIDDEN`, `APPEARING`, `COMPACT`, `EXPANDED`, `PINNED`, `DISMISSING`) with explicit transition table, metadata tracking (`previousState`, `targetState`, `transitionReason`, `transitionTimestamp`), and invalid-transition rejection.
   - **Event Coordinator (`events/eventCoordinator.ts`, `eventQueue.ts`, `eventPriority.ts`):** Deterministic 4-tier priority queue (`CRITICAL > HIGH > NORMAL > LOW`) with `dedupeKey` deduplication, expiration pruning, higher-priority interruption, critical-event protection, and configurable hide policy (`preserve_critical`).
   - **Transition Controller (`engine/transitionController.ts`):** Lifecycle-safe scheduling for appearance, dismissal, and auto-dismissal timers (paused while hovering/interacting in `EXPANDED`, disabled in `PINNED`).
   - **Interaction Engine (`engine/interactionEngine.ts`):** Centralized facade exposing `showIsland`, `hideIsland`, `expandIsland`, `collapseIsland`, `pinIsland`, `unpinIsland`, `toggleIsland`, `dispatchIslandEvent`, and `dismissCurrentEvent`, synchronizing Zustand stores and native Tauri window state with failure rollback.
   - **Zustand Stores (`src/stores/`):** Separated into `useIslandStore` (presentation & window mirror), `useEventStore` (active event & queue), and `useInteractionStore` (hover/interaction, reduced motion, auto-dismiss, hide policy).

3. **Native Integration Layer (`src-tauri/src/`)**
   - `main.rs` / `lib.rs`: Tauri builder with `tauri-plugin-single-instance`, `tauri-plugin-global-shortcut`, tray setup, `CloseRequested` close-to-hide interception, and `ScaleFactorChanged` re-centering.
   - `state/island_state.rs`: `IslandConfig`, dynamic `active_width`/`active_height` runtime tracking, and `validate_island_dimensions` bounds checks (`240–720 × 48–400`).
   - `services/positioning.rs`: Pure DPI-aware top-center coordinate calculation with off-screen clamping for both Compact (`380 × 64`) and Expanded (`440 × 176`) dimensions.
   - `services/window_manager.rs`: Centralized `show`, `hide`, `toggle`, `is_visible`, `recenter`, `resize`, `open_and_focus`, `get_status`, and event emitters.
   - `services/shortcut.rs`: Global `Ctrl+Shift+V` shortcut emitting `island://shortcut-triggered` to the interaction engine.
   - `services/tray.rs`: Windows system tray (`Open VORTEX`, `Show Island`, `Hide Island`, `Exit VORTEX`).

---

## 2. IPC Contract (Phase 02)

### Commands (Frontend -> Rust)
- `show_island() -> Result<(), String>`
- `hide_island() -> Result<(), String>`
- `toggle_island() -> Result<bool, String>`
- `get_island_visibility() -> Result<bool, String>`
- `recenter_island() -> Result<(), String>`
- `resize_island(width: f64, height: f64) -> Result<IslandStatus, String>`
- `get_island_status() -> Result<IslandStatus, String>`

### Events (Rust -> Frontend)
- `island://visibility-changed` — payload `{ visible: boolean, always_on_top: boolean }`
- `island://shortcut-triggered` — payload `{ shortcut: string }`

---

## 3. Architecture Diagrams

- [System Architecture](diagrams/system-architecture.mmd)
- [Island State Machine](diagrams/island-state-machine.mmd)
- [Event Flow](diagrams/event-flow.mmd)
- [Native Integration Boundaries](diagrams/native-boundaries.mmd)
