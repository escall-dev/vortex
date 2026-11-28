# VORTEX Dynamic Island — Development Guidelines

## 1. Language & Type Safety
- **TypeScript Strict Mode:** `"strict": true`, `"noUnusedLocals": true`, `"noUnusedParameters": true`. Avoid `any`; define explicit interfaces in `src/types/`.
- **Rust:** Prefer explicit `Result<T, String>` error propagation over `.unwrap()` in runtime code paths. Keep native operations isolated in `src-tauri/src/services/`.

## 2. Architecture Boundaries
- React components (`src/components/`) must never call `@tauri-apps/api/core` `invoke` or window APIs directly. Route all native calls through `src/services/native/` and event listeners through `src/services/events/`.
- Keep shared frontend state in Zustand stores (`src/stores/`).
- Suspend timers or visual polling in React hooks when `visible === false` to preserve CPU and battery on the 8 GB target device.

## 3. Effect & Listener Hygiene
- Always clean up Tauri event listeners in `useEffect` return callbacks, guarding against React 19 StrictMode double-invocation where an async `listen()` resolves after unmount.

## 4. Testing & Verification
- Never mark a task complete without running automated checks (`npm run typecheck`, `npm test`, `npm run build`, `cargo test`, `cargo check`) and verifying Windows runtime behavior.
- Keep commits small, focused, and formatted with Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`).
