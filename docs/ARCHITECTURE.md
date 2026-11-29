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

> **Tip (In-IDE Viewing):** Open this file in Markdown Preview (`Ctrl+Shift+V`) to see all four SVG diagrams rendered directly inside the IDE—no external browser required. Expand any **Mermaid Source** block below to view or edit the Mermaid diagram inline.
>
> Optional browser gallery: [Visual Diagram Gallery (HTML/SVG)](diagrams/index.html)

### 3.1 System Architecture (Phase 02C)

![VORTEX System Architecture](diagrams/system-architecture.svg)

<details>
<summary>View Mermaid Source (system-architecture.mmd)</summary>

```mermaid
flowchart LR
  subgraph Frontend["Frontend Layer (React 19 + TypeScript)"]
    UI["Island UI Surface - CompactView, 9 Expanded Views, Notch/Bump"]
    Engine["InteractionEngine - StateMachine, EventQueue, TransitionController"]
    Stores["Zustand Stores (5) - Island, Event, Interaction, ExpandedView, Widgets"]
    UI --> Engine
    Engine --> Stores
    Stores -. "subscribe" .-> UI
  end

  subgraph IPC["Tauri 2 IPC Contract"]
    Cmds["Typed Commands (13) - 9 window/dock, 4 media invoke()"]
    Events["Typed Events (2) - visibility-changed, shortcut-triggered"]
  end

  subgraph Native["Native Layer (Rust + Windows 11)"]
    WinMgr["Window and Dock Manager - Notch y=0, Floating, 120x8 Bump"]
    Services["Media and Positioning Services - GSMTC Media, DPI Clamping, IslandState"]
    OSHooks["OS Integrations - Tray, Ctrl+Shift+V, SingleInstance"]
    WinMgr --> Services
    OSHooks --> WinMgr
  end

  Engine -- "windowService / mediaService" --> Cmds
  Cmds --> WinMgr
  Cmds --> Services
  OSHooks -. "emit" .-> Events
  Events -. "islandEvents.ts" .-> Engine
```

</details>

### 3.2 Island State Machine & Orthogonal Dock Modes

![VORTEX Island State Machine and Dock Modes](diagrams/island-state-machine.svg)

<details>
<summary>View Mermaid Source (island-state-machine.mmd)</summary>

```mermaid
stateDiagram-v2
  [*] --> HIDDEN : App initialized (or native bump/hide)
  [*] --> COMPACT : Startup visible (NOTCH at y=0)

  HIDDEN --> APPEARING : user_show / global_shortcut / event_dispatch / native_sync

  APPEARING --> COMPACT : animation_complete (default 248x32)
  APPEARING --> EXPANDED : animation_complete (explicit destination)
  APPEARING --> PINNED : animation_complete (explicit destination)
  APPEARING --> DISMISSING : user_hide / global_shortcut

  COMPACT --> EXPANDED : user_expand (click / keyboard -> 9 views)
  COMPACT --> PINNED : user_pin
  COMPACT --> DISMISSING : user_hide / global_shortcut / auto_dismiss

  EXPANDED --> COMPACT : user_collapse / user_escape
  EXPANDED --> PINNED : user_pin
  EXPANDED --> DISMISSING : user_hide / global_shortcut

  PINNED --> COMPACT : user_unpin / user_collapse
  PINNED --> EXPANDED : user_expand
  PINNED --> DISMISSING : user_hide / global_shortcut (auto_dismiss blocked)

  DISMISSING --> HIDDEN : animation_complete (native BUMP 120x8 + hidePolicy)
  DISMISSING --> APPEARING : event_interrupt (HIGH/CRITICAL) / user_show
  DISMISSING --> PINNED : user_pin (interrupts dismissal)

  note right of COMPACT
    Orthogonal Dock Modes (Phase 02C):
    NOTCH (y=0 + SVG ears) -- drag >28px --> FLOATING (free x,y)
    FLOATING -- snap <=18px --> NOTCH
    NOTCH / FLOATING -- hide / tray --> BUMP (120x8 at y=0)
    BUMP -- click --> NOTCH
  end note
```

</details>

### 3.3 Runtime Event & Interaction Flow

![VORTEX Event and Interaction Flow](diagrams/event-flow.svg)

<details>
<summary>View Mermaid Source (event-flow.mmd)</summary>

```mermaid
sequenceDiagram
  participant UI as User / React UI
  participant Engine as InteractionEngine
  participant Coord as EventCoordinator
  participant Win as Rust WindowManager
  participant OS as Windows 11 OS

  UI->>Engine: expandIsland("user_expand")
  Engine->>Win: resize_island(440, 176)
  Win-->>Engine: IslandStatus (NOTCH, y=0)
  Engine->>UI: COMPACT -> EXPANDED (Motion)

  UI->>Engine: dispatchIslandEvent(CRITICAL)
  Engine->>Coord: preempt lower tier, enqueue interrupted
  Coord-->>UI: render CRITICAL (no auto-dismiss)

  opt Global Shortcut Ctrl+Shift+V
    OS--)Win: Ctrl+Shift+V pressed
    Win--)Engine: emit "island://shortcut-triggered"
    Engine->>Win: hide_island() -> BUMP (120x8 at y=0)
    Engine->>Coord: applyHidePolicy("preserve_critical")
  end
```

</details>

### 3.4 Native Integration Boundaries

![VORTEX Native Integration Boundaries](diagrams/native-boundaries.svg)

<details>
<summary>View Mermaid Source (native-boundaries.mmd)</summary>

```mermaid
flowchart LR
  subgraph Sandbox["Sandbox: Frontend (WebView2 / React)"]
    UI["React Components - IslandContainer, 9 Views, Stores"]
    Services["Native Service Clients - src/services/native/window,media"]
  end

  subgraph Gate["Privileged Gate: Tauri 2 IPC"]
    IPC["Typed IPC Gate - invoke(), listen(), capabilities"]
    Rule["Policy: No Direct OS Calls - UI isolated from Win32 / GSMTC"]
  end

  subgraph Trusted["Trusted: Backend (Rust + Windows 11)"]
    Rust["Commands and Native Services - src-tauri/src/commands,services"]
    WinAPI["Windows 11 Native APIs - Win32, Tray, DPI, GSMTC Media"]
  end

  UI -- "Typed Calls" --> Services
  Services -- "Permitted Ingress" --> IPC
  IPC -- "Validated IPC" --> Rust
  Rust -- "OS Syscalls" --> WinAPI
  UI -. "Blocked Bypass" .-x Rule
```

</details>

- Standalone SVG files: [system-architecture.svg](diagrams/system-architecture.svg) · [island-state-machine.svg](diagrams/island-state-machine.svg) · [event-flow.svg](diagrams/event-flow.svg) · [native-boundaries.svg](diagrams/native-boundaries.svg)
- Standalone Mermaid files: [system-architecture.mmd](diagrams/system-architecture.mmd) · [island-state-machine.mmd](diagrams/island-state-machine.mmd) · [event-flow.mmd](diagrams/event-flow.mmd) · [native-boundaries.mmd](diagrams/native-boundaries.mmd)
