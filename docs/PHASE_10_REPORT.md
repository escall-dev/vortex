# VORTEX Dynamic Island — Phase 10 Completion Report (Automatic Updates via GitHub Releases)

**Project:** VORTEX Dynamic Island  
**Phase:** 10 — Tauri 2 Automatic Updates via GitHub Releases  
**Date:** 2026-11-29  
**Platform:** Windows 11 (x64)

---

## 1. Pre-Implementation Checkpoint

- Verified clean working tree on `main` at commit `567d205` (`feat: implement dynamic island window management and core UI components`).
- Inspected `src-tauri/Cargo.toml`, `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/src/lib.rs`, `src/features/island/views/SettingsView.tsx`, and `docs/IMPLEMENTATION_STATUS.md`.

---

## 2. Signing Key & Tauri 2 Configuration

- **Local Ed25519 Signing Keypair:**
  - Generated outside the repository at `%USERPROFILE%\.tauri\vortex.key` (private key, never committed) and `%USERPROFILE%\.tauri\vortex.key.pub` (public key) with an empty passphrase (`--ci`).
- **Backend Plugins (`src-tauri/Cargo.toml` & `src-tauri/src/lib.rs`):**
  - Added `tauri-plugin-updater = "2"` and `tauri-plugin-process = "2"` while preserving all `[profile.release]` size optimizations (`strip = true`, `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`).
  - Registered `.plugin(tauri_plugin_updater::Builder::new().build())` and `.plugin(tauri_plugin_process::init())`.
- **Capabilities (`src-tauri/capabilities/default.json`):**
  - Added `"updater:default"`, `"process:default"`, and `"process:allow-restart"` for the `"island"` window.
- **Updater Manifest (`src-tauri/tauri.conf.json`):**
  - `bundle.createUpdaterArtifacts`: `true`
  - `plugins.updater.pubkey`: embedded generated Ed25519 public key
  - `plugins.updater.windows.installMode`: `"passive"`
  - `plugins.updater.endpoints`: `["https://github.com/escall-dev/vortex/releases/latest/download/latest.json"]`

---

## 3. Frontend Updater Service, Startup Check & Settings UI

- **Native Updater Service (`src/services/native/updaterService.ts`):**
  - Wraps `getVersion()` from `@tauri-apps/api/app`, `check()` from `@tauri-apps/plugin-updater`, and `relaunch()` from `@tauri-apps/plugin-process` with safe non-Tauri fallbacks.
  - Tracks download progress (`Started`, `Progress`, `Finished`) and maps offline/network errors, 404/unpublished releases, and signature failures into clean user-facing messages.
- **Store & 5-Second Silent Startup Check (`src/stores/useUpdaterStore.ts`, `src/hooks/useUpdaterSync.ts`, `src/app/App.tsx`):**
  - Runs one silent background check 5 seconds after startup without blocking initial UI rendering.
  - Silently ignores offline/missing-release errors during the background check so startup stays quiet.
- **Settings UI & Subtle Rail Indicator (`src/features/island/views/SettingsView.tsx`, `src/features/island/components/ExpandedView.tsx`):**
  - Added an **Updates** section inside Settings displaying the current version (`v1.0.0`), a **Check for Updates** button, download progress bar + percentage, status/error feedback, and an **Install and Restart** button when a newer version is available.
  - Added a subtle accent dot on the Settings navigation rail tab when an update is available (no intrusive popups).

---

## 4. GitHub Actions Release Automation & Secrets Guide

Created `.github/workflows/release.yml` triggered on version tag pushes (`v*`). On every matching tag push, GitHub Actions runs on `windows-latest`, builds the signed Windows NSIS installer via `tauri-apps/tauri-action@v0`, and publishes the NSIS setup `.exe`, `.sig` signature file, and `latest.json` directly to GitHub Releases on `escall-dev/vortex`.

### Required GitHub Repository Secrets (`Settings → Secrets and variables → Actions`)

| Secret Name | Value |
| :--- | :--- |
| `TAURI_SIGNING_PRIVATE_KEY` | Full contents of `%USERPROFILE%\.tauri\vortex.key` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Empty string `""` (or leave unset if using the empty-passphrase key generated in Phase 10) |

> **Repository Visibility Reminder:** Ensure `https://github.com/escall-dev/vortex` is **Public** so the Tauri updater can fetch `https://github.com/escall-dev/vortex/releases/latest/download/latest.json` without authentication errors.

### Tag Release Commands (Example for `v1.0.1`)

1. Bump `"version"` to `"1.0.1"` in `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`.
2. Commit and push the version bump + tag:
   ```powershell
   git add package.json src-tauri/Cargo.toml src-tauri/tauri.conf.json
   git commit -m "chore(release): bump version to 1.0.1"
   git push origin main
   git tag v1.0.1
   git push origin v1.0.1
   ```
3. GitHub Actions will automatically build and publish `VORTEX Dynamic Island_1.0.1_x64-setup.exe`, `VORTEX Dynamic Island_1.0.1_x64-setup.exe.sig`, and `latest.json`.

---

## 5. Signed Build Artifacts

| Artifact | Path | Exact Size |
| :--- | :--- | :--- |
| **Standalone Release Binary** | `src-tauri/target/release/vortex.exe` | **`4.77 MB`** (`5,006,848` bytes) |
| **Signed Windows NSIS Installer** | `src-tauri/target/release/bundle/nsis/VORTEX Dynamic Island_1.0.0_x64-setup.exe` | **`2.00 MiB`** (`2,099,465` bytes) |
| **Ed25519 Updater Signature** | `src-tauri/target/release/bundle/nsis/VORTEX Dynamic Island_1.0.0_x64-setup.exe.sig` | **`456 bytes`** |

---

## 6. Validation Summary

| Check | Command | Result |
| :--- | :--- | :--- |
| TypeScript strict check | `npm run typecheck` | **PASS** (0 errors) |
| Frontend Vitest suite | `npm test` | **PASS** (14 test files, **55/55** passed, including 5 new tests in `tests/unit/updater.test.tsx`) |
| Frontend production build | `npm run build` | **PASS** (`dist/` built cleanly in 1.18s) |
| Rust backend check | `cargo check --manifest-path src-tauri/Cargo.toml` | **PASS** (0 errors, 0 warnings) |
| Rust backend unit tests | `cargo test --manifest-path src-tauri/Cargo.toml` | **PASS** (**42/42** passed) |
| Signed Tauri production bundle | `npx tauri build` (with `TAURI_SIGNING_PRIVATE_KEY`) | **PASS** (NSIS `.exe` + `.sig` generated and verified) |
