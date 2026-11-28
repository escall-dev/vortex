# VORTEX Dynamic Island

## Master Project Specification, Technical Architecture and Development Roadmap

**Project Code:** VORTEX  
**Product Name:** VORTEX Dynamic Island  
**Document Version:** 1.0.0  
**Project Status:** Planning and Foundation  
**Target Platform:** Windows 11  
**Primary Device:** Lenovo IdeaPad Slim 3  
**Development Approach:** AI-assisted, modular, incremental development  
**Initial Deployment:** Personal desktop application

---

# 1. Project Overview

## 1.1 Description

VORTEX Dynamic Island is a lightweight, interactive Windows desktop companion inspired by Apple's Dynamic Island.

It provides contextual system information, media controls, connectivity monitoring, notifications, and quick actions through a floating, animated interface positioned at the top of the desktop.

VORTEX uses a hybrid visibility model. The interface remains hidden during idle periods and appears when triggered by relevant system events, application events, or user interaction.

The application will operate locally without requiring an external backend, user account, or cloud infrastructure.

## 1.2 Vision

Build a polished, responsive, and resource-efficient desktop companion that integrates naturally into Windows 11.

VORTEX should provide a unified interface for frequently accessed system information and desktop actions.

## 1.3 Product Objectives

1. Develop a floating, transparent desktop interface.
2. Implement dynamic expansion and contraction animations.
3. Integrate with Windows-native system capabilities.
4. Provide real-time system and connectivity information.
5. Support media playback controls.
6. Display contextual notifications.
7. Provide convenient desktop quick actions.
8. Support customizable application behavior.
9. Maintain low resource consumption.
10. Establish a modular and maintainable architecture.

---

# 2. Target Environment

## Primary Hardware

Lenovo IdeaPad Slim 3

| Component        | Specification     |
| ---------------- | ----------------- |
| Processor        | AMD Ryzen 5 5625U |
| Memory           | 8 GB RAM          |
| Storage          | 512 GB SSD        |
| Operating System | Windows 11        |
| Architecture     | x64               |

The application should prioritize efficient background execution because the target device has limited memory compared with higher-end desktop systems.

## Platform Requirements

- Windows 11 compatibility.
- Native desktop window management.
- Transparent and undecorated window support.
- System tray integration.
- Keyboard shortcut support.
- Windows API integration.
- Local data persistence.
- Startup integration.

---

# 3. Product Features and Functional Modules

## 3.1 Island Interaction Engine

The central application module.

Responsibilities:

- Manage island visibility.
- Handle collapsed and expanded states.
- Control animation transitions.
- Manage event priorities.
- Handle automatic dismissal.
- Support manual expansion.
- Support pinning.
- Handle mouse and keyboard interactions.
- Coordinate multiple active feature modules.

Defined states:

1. HIDDEN
2. APPEARING
3. COMPACT
4. EXPANDED
5. PINNED
6. DISMISSING

The interaction engine will use an explicit state machine to control transitions and prevent conflicting interface states.

## 3.2 Media Integration

Purpose: Provide media information and playback controls.

Features:

- Detect active media sessions.
- Display track title.
- Display artist.
- Display album artwork.
- Play and pause.
- Previous and next track.
- Display playback progress.
- Detect media session changes.

Preferred integration: Windows Global System Media Transport Controls (GSMTC).

## 3.3 System Monitoring

Purpose: Provide essential laptop hardware information.

Features:

- CPU utilization.
- RAM consumption.
- Battery percentage.
- Charging status.
- Power status.
- Supported hardware telemetry.
- Configurable monitoring intervals.

The system monitor should operate independently from the island's visual visibility.

## 3.4 Connectivity Monitoring

Purpose: Provide network awareness.

Features:

- Wi-Fi connection status.
- Active network name.
- Network interface information.
- Upload speed.
- Download speed.
- Internet connectivity.
- Connection change detection.

## 3.5 Notification Center

Purpose: Display contextual desktop notifications.

Features:

- Application-generated notifications.
- Relevant system event notifications.
- Notification previews.
- Notification expiration.
- Notification history.
- Notification priority handling.

External Windows application notifications require a separately evaluated Windows integration strategy.

## 3.6 Quick Actions

Purpose: Provide convenient access to common desktop controls.

Features:

- System volume control.
- Screen brightness adjustment.
- Microphone mute shortcuts.
- Windows Settings shortcuts.
- Application shortcuts.
- Quick access controls.

Operations should use supported Windows interfaces and handle unsupported hardware capabilities gracefully.

## 3.7 Application Settings

Purpose: Allow customization of the VORTEX experience.

Features:

- Island visibility configuration.
- Automatic dismissal duration.
- Animation settings.
- Module enablement.
- Monitoring intervals.
- Keyboard shortcuts.
- Startup behavior.
- Appearance customization.
- Notification preferences.

## 3.8 System Tray

Purpose: Provide persistent background application access.

Features:

- Open VORTEX.
- Show or hide island.
- Pin or unpin island.
- Open application settings.
- Restart interface.
- Exit application.

---

# 4. User Experience and Interface Specification

## 4.1 Visual Identity

VORTEX will use a futuristic, minimal, dark-first design.

Primary design characteristics:

- Black and dark graphite surfaces.
- Electric blue and cyan accents.
- Rounded pill-shaped container.
- Translucent glass surfaces.
- Subtle borders.
- Controlled shadows and glow effects.
- Smooth transitions.
- Minimal typography.
- Contextual content layouts.

The application should retain a consistent visual identity across all feature modules.

## 4.2 Hybrid Visibility Behavior

VORTEX should remain hidden during normal idle operation.

The interface appears when:

- Media playback starts or changes.
- Volume changes.
- Battery status requires attention.
- A network connection changes.
- A relevant notification arrives.
- The user activates a keyboard shortcut.

The island supports:

- Automatic appearance.
- Compact presentation.
- Manual expansion.
- Temporary pinning.
- Automatic dismissal.
- Manual dismissal.

## 4.3 Interaction Principles

1. Keep the compact interface unobtrusive.
2. Display only relevant information.
3. Prioritize important events.
4. Prevent overlapping notifications.
5. Maintain smooth transitions.
6. Preserve interaction responsiveness.
7. Avoid interrupting full-screen applications unnecessarily.

---

# 5. Technical Stack

## 5.1 Frontend

| Technology       | Responsibility                |
| ---------------- | ----------------------------- |
| React            | UI architecture               |
| TypeScript       | Type safety                   |
| Vite             | Development and build tooling |
| Tailwind CSS     | Styling                       |
| Motion for React | Animation                     |
| Zustand          | State management              |
| Lucide           | Icons                         |

## 5.2 Desktop and Backend

| Technology   | Responsibility                     |
| ------------ | ---------------------------------- |
| Tauri 2      | Desktop application framework      |
| Rust         | Native application logic           |
| Serde        | Serialization                      |
| Tauri IPC    | Frontend and backend communication |
| Windows APIs | Native integrations                |

## 5.3 Persistence

| Technology | Responsibility                 |
| ---------- | ------------------------------ |
| SQLite     | Structured local persistence   |
| JSON       | Simple application preferences |

SQLite should be introduced when structured records such as notification history or configurable profiles require it. Simple settings do not require a database.

## 5.4 Testing

| Technology             | Responsibility                |
| ---------------------- | ----------------------------- |
| Vitest                 | Frontend unit tests           |
| Rust test framework    | Backend unit tests            |
| Integration tests      | Native service validation     |
| Manual Windows testing | Desktop behavior verification |

---

# 6. System Architecture

VORTEX will follow a modular monolithic architecture.

The application consists of a React frontend, a Rust backend, and isolated feature services.

## 6.1 Presentation Layer

Technology: React and TypeScript.

Responsibilities:

- Render the floating island.
- Display feature-specific content.
- Handle user interactions.
- Present animations.
- Display application settings.
- Reflect application state.

## 6.2 Application Layer

Technology: Zustand and application event management.

Responsibilities:

- Manage island state.
- Coordinate feature modules.
- Handle application events.
- Manage event priorities.
- Manage frontend application state.
- Coordinate visibility transitions.

## 6.3 Native Integration Layer

Technology: Tauri 2 and Rust.

Responsibilities:

- Execute native commands.
- Publish asynchronous events.
- Handle operating system interactions.
- Manage native services.
- Provide system information.
- Control supported Windows functionality.

## 6.4 Native Services

The backend will contain independent services:

1. Island Window Manager.
2. Media Service.
3. System Monitor.
4. Battery Service.
5. Network Service.
6. Notification Service.
7. Quick Actions Service.
8. Settings Service.

Each service should expose a defined interface and avoid unnecessary dependencies on other services.

## 6.5 Communication Strategy

Use Tauri commands for request-response operations.

Examples:

- Retrieve current battery status.
- Retrieve system information.
- Execute a media control.
- Change an application preference.

Use Tauri events for asynchronous updates.

Examples:

- Media session changed.
- Battery status changed.
- Network disconnected.
- Notification received.
- System telemetry updated.

React components must never directly access Windows APIs.

Rust owns native system integrations.

---

# 7. Event Management and Priority

VORTEX will use a centralized event coordinator.

## Event Priority

| Priority | Example                                 |
| -------- | --------------------------------------- |
| Critical | Critical battery, network disconnection |
| High     | Incoming notification, media change     |
| Normal   | Volume change, charging state           |
| Low      | Routine telemetry updates               |

The event coordinator should support:

- Event prioritization.
- Event expiration.
- Deduplication.
- Event queue management.
- Interrupt handling.
- Context-aware presentation.

Repeated events should update existing interface content when appropriate.

For example, repeated volume changes should update one active volume indicator rather than create multiple notifications.

---

# 8. Performance and Reliability Requirements

The primary hardware target has 8 GB RAM.

The application must prioritize efficiency.

## Initial Engineering Targets

| Metric                    | Target                 |
| ------------------------- | ---------------------- |
| Idle CPU usage            | Under 1% average       |
| Idle RAM consumption      | Under 100 MB           |
| Animation performance     | 60 FPS target          |
| Startup time              | Under 3 seconds        |
| Background monitoring     | Configurable intervals |
| External network requests | None by default        |

These are provisional targets that must be measured and adjusted through actual testing.

## Optimization Strategy

- Avoid unnecessary React rerenders.
- Separate telemetry updates from visual state.
- Use event-driven updates where possible.
- Implement adaptive polling.
- Avoid expensive operations during rendering.
- Cache album artwork.
- Suspend unnecessary visual updates while hidden.
- Use lightweight native services.
- Prevent duplicate application instances.
- Handle temporary integration failures gracefully.

---

# 9. Proposed Project Structure

```text
vortex-dynamic-island/
│
├── docs/
│   ├── PROJECT_PLAN.md
│   ├── PRODUCT_SPECIFICATION.md
│   ├── ARCHITECTURE.md
│   ├── TECHNICAL_DECISIONS.md
│   ├── IMPLEMENTATION_STATUS.md
│   ├── DEVELOPMENT_GUIDELINES.md
│   └── diagrams/
│       ├── system-architecture.mmd
│       ├── island-state-machine.mmd
│       └── event-flow.mmd
│
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   └── providers/
│   │
│   ├── components/
│   │   ├── island/
│   │   ├── layouts/
│   │   ├── controls/
│   │   └── shared/
│   │
│   ├── features/
│   │   ├── media/
│   │   ├── system-monitor/
│   │   ├── connectivity/
│   │   ├── notifications/
│   │   ├── quick-actions/
│   │   └── settings/
│   │
│   ├── services/
│   │   ├── native/
│   │   ├── events/
│   │   └── persistence/
│   │
│   ├── stores/
│   ├── hooks/
│   ├── types/
│   ├── constants/
│   └── styles/
│
├── src-tauri/
│   ├── src/
│   │   ├── main.rs
│   │   ├── lib.rs
│   │   ├── commands/
│   │   ├── events/
│   │   ├── services/
│   │   ├── integrations/
│   │   └── state/
│   │
│   ├── capabilities/
│   ├── icons/
│   ├── Cargo.toml
│   └── tauri.conf.json
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
│
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

The structure is a proposed starting point. Actual directories should follow the selected Tauri project template and implementation requirements.

---

# 10. Development Standards

The following rules apply throughout development.

1. Use TypeScript strict mode.
2. Keep React components focused and reusable.
3. Keep native Windows operations inside Rust services.
4. Use typed interfaces for frontend and backend communication.
5. Use Zustand for shared frontend state.
6. Keep feature-specific logic inside its corresponding module.
7. Keep island visibility management centralized.
8. Avoid unnecessary dependencies.
9. Document important technical decisions.
10. Write tests for critical application behavior.
11. Validate changes before marking tasks complete.
12. Update implementation documentation after each milestone.
13. Maintain clean and meaningful Git commits.
14. Never claim a feature works without verification.
15. Do not introduce cloud dependencies without an explicit requirement.

---

# 11. Phase 00: Foundation and Project Initialization

## Objective

Establish the complete technical, architectural, and documentation foundation before implementing application features.

Phase 00 focuses on preparation, environment validation, project initialization, and documentation.

## Task Breakdown

### 00.01 Environment Audit

Inspect:

- Windows version and build.
- Node.js.
- npm or another package manager.
- Rust toolchain.
- Cargo.
- Visual Studio C++ build tools.
- WebView2 runtime.
- Git.
- Available storage.
- Hardware specifications.

Do not modify existing development configurations without identifying a requirement.

### 00.02 Project Initialization

Initialize:

- Tauri 2.
- React.
- TypeScript.
- Vite.
- Tailwind CSS.
- Motion for React.
- Zustand.
- Rust backend.

Validate the initial desktop application.

### 00.03 Documentation Creation

Create:

- PROJECT_PLAN.md
- PRODUCT_SPECIFICATION.md
- ARCHITECTURE.md
- TECHNICAL_DECISIONS.md
- IMPLEMENTATION_STATUS.md
- DEVELOPMENT_GUIDELINES.md

### 00.04 Architecture Diagrams

Create Mermaid diagrams covering:

- System architecture.
- Island state machine.
- Application event flow.
- Native integration boundaries.

### 00.05 Configuration Validation

Validate:

- Dependency installation.
- TypeScript configuration.
- Vite configuration.
- Tailwind configuration.
- Tauri configuration.
- Rust compilation.
- Git configuration.

### 00.06 Documentation Validation

Verify:

- Markdown formatting.
- Internal document references.
- Mermaid syntax.
- Consistency across documentation.
- Requirement traceability.
- Phase and milestone definitions.

### 00.07 Phase Completion Review

Produce:

- Completed task report.
- Environment audit results.
- Documentation inventory.
- Known issues.
- Outstanding decisions.
- Phase 01 readiness assessment.

## Phase 00 Acceptance Criteria

- [ ] Environment audit completed.
- [ ] Development dependencies verified.
- [ ] Repository initialized.
- [ ] Tauri desktop application launches.
- [ ] Product specification documented.
- [ ] Technical architecture documented.
- [ ] Technical decisions recorded.
- [ ] Mermaid diagrams validated.
- [ ] Development guidelines established.
- [ ] Implementation roadmap established.
- [ ] Documentation validation passed.
- [ ] Phase 00 completion report prepared.

---

# 12. Development Roadmap

| Phase | Name                | Primary Deliverable                   |
| ----- | ------------------- | ------------------------------------- |
| 00    | Foundation          | Environment and documentation         |
| 01    | Island Core         | Floating window and window management |
| 02    | Interaction Engine  | State machine and animations          |
| 03    | System Intelligence | CPU, RAM, battery and network         |
| 04    | Media Integration   | Windows media controls                |
| 05    | Notification Center | Notification presentation             |
| 06    | Quick Actions       | Volume, brightness and shortcuts      |
| 07    | Personalization     | Themes and preferences                |
| 08    | Optimization        | Performance and reliability           |
| 09    | Release             | Installer and startup integration     |

## Phase 01: Island Core

Deliverables:

- Transparent floating window.
- Top-center positioning.
- Undecorated interface.
- Always-on-top behavior.
- Initial compact layout.
- Window sizing and positioning.
- System tray foundation.

Acceptance: VORTEX launches and displays a stable floating interface on Windows 11.

## Phase 02: Interaction Engine

Deliverables:

- Explicit island state machine.
- Compact and expanded states.
- Animation transitions.
- Event coordinator.
- Keyboard shortcut.
- Pinning.
- Automatic dismissal.

Acceptance: VORTEX responds consistently to user interactions and simulated application events.

## Phase 03: System Intelligence

Deliverables:

- CPU monitoring.
- RAM monitoring.
- Battery monitoring.
- Network information.
- Connectivity status.

Acceptance: VORTEX displays accurate information from supported native system interfaces.

## Phase 04: Media Integration

Deliverables:

- Media session detection.
- Album artwork.
- Track information.
- Playback controls.
- Session change events.

Acceptance: VORTEX controls compatible Windows media sessions.

## Phase 05: Notification Center

Deliverables:

- Application notifications.
- External notification integration.
- Notification queue.
- Priority management.
- Expiration handling.

Acceptance: Notifications appear according to the defined priority and visibility rules.

## Phase 06: Quick Actions

Deliverables:

- Volume controls.
- Brightness controls.
- Microphone shortcuts.
- Windows Settings shortcuts.

Acceptance: Supported system actions execute and report their results correctly.

## Phase 07: Personalization

Deliverables:

- Settings interface.
- Appearance customization.
- Module configuration.
- Monitoring preferences.
- Persistent settings.

Acceptance: User preferences survive application restarts.

## Phase 08: Optimization

Deliverables:

- CPU profiling.
- Memory profiling.
- Startup optimization.
- Event handling improvements.
- Reliability testing.
- Hardware compatibility checks.

Acceptance: Application performance meets the measured and approved engineering targets.

## Phase 09: Release

Deliverables:

- Production build.
- Windows installer.
- Application icon.
- Version management.
- Startup integration.
- Final documentation.

Acceptance: VORTEX installs, launches, operates, and uninstalls correctly.

---

# 13. Version Management

Use semantic versioning.

Format:

MAJOR.MINOR.PATCH

Examples:

- 0.1.0: Initial foundation.
- 0.2.0: Island interaction engine.
- 0.3.0: System monitoring.
- 0.4.0: Media integration.
- 0.5.0: Notifications.
- 0.6.0: Quick actions.
- 0.7.0: Personalization.
- 0.8.0: Optimization.
- 1.0.0: Stable personal release.

Version updates must reflect actual implementation progress.

---

# 14. Definition of Done

Every task must meet the following conditions:

1. Requirements are defined.
2. Implementation follows the established architecture.
3. Relevant TypeScript and Rust checks pass.
4. Relevant automated tests pass.
5. Manual validation is completed where required.
6. Existing functionality remains stable.
7. Technical decisions are documented.
8. Implementation status is updated.
9. Git changes are reviewed.
10. Acceptance criteria are satisfied.

A task must not be marked complete solely because an AI agent generated the code.

---

# 15. Project Execution Strategy

VORTEX will follow an incremental, AI-assisted development workflow.

The AI coding agent will:

- Inspect the existing repository before making changes.
- Read project documentation before implementation.
- Follow the approved architecture.
- Plan complex tasks before editing files.
- Implement one defined task at a time.
- Validate changes after implementation.
- Report modified files and validation results.
- Update implementation tracking.
- Identify blockers instead of inventing solutions.

The developer retains responsibility for reviewing architecture, approving technical decisions, testing application behavior, and accepting completed milestones.

No phase should automatically begin without reviewing the previous phase's acceptance criteria.

---

# 16. Initial Project Success Definition

VORTEX succeeds when it becomes a stable, lightweight, and useful part of the Windows desktop experience.

The initial objective is not to build every feature immediately.

The first priority is to establish a reliable floating island with correct window behavior, polished animations, and a modular foundation.

Once the core works, system intelligence, media, connectivity, notifications, and quick actions will progressively transform VORTEX into a complete desktop companion.

**Project Motto:**

"Your desktop. Your control. Your VORTEX."
