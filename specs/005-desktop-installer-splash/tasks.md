---
description: "Task list for 005-desktop-installer-splash (Inno Setup + Auto-Updater + SHA-256 + SignPath)"
---

# Tasks: Instalador Profesional (Inno Setup), Sistema de Actualizaciones, SHA-256 y Preparación SignPath

**Input**: Design documents from `/specs/005-desktop-installer-splash/`

**Prerequisites**: `plan.md` (required), `spec.md` (required for user stories), `research.md`, `data-model.md`, `contracts/installer-and-lifecycle.md`, `quickstart.md`

**Tests**: Syntax checks (`node --check`), `.ico` generation, unpacked build validation, and Inno Setup / `SHA256SUMS.txt` verification included in Polish phase.

**Organization**: Tasks are grouped by user story (`US1`–`US4`) to enable independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (`US1`, `US2`, `US3`, `US4`)
- Exact file paths are included in all descriptions

---

## Phase 1: Setup (Packaging & Icon Infrastructure)

**Purpose**: Prepare multi-resolution Windows `.ico` asset and bundled release notes

- [X] T001 [P] Create pure Node.js PNG-to-ICO generator cropping outer transparent padding from `assets/logo.png` and outputting `build/icon.ico` in scripts/generate-ico.js
- [X] T002 [P] Create formatted version history file bundled into the installer and linked from the completion wizard screen in RELEASE_NOTES.md

---

## Phase 2: Foundational (Electron Unpacked Build & Metadata)

**Purpose**: Configure `electron-builder` to output `dist/win-unpacked` + `ScreenShot-Portable.exe` with `LICENSE` and `RELEASE_NOTES.md` ready for Inno Setup

**⚠️ CRITICAL**: Must complete before building the Inno Setup installer

- [X] T003 Update scripts (`pack:win`, `dist:win`), set `build.win.icon` to `build/icon.ico`, and include `LICENSE` and `RELEASE_NOTES.md` in `build.extraResources` in package.json

**Checkpoint**: Foundation ready — `electron-builder` produces a clean self-contained `dist/win-unpacked` folder

---

## Phase 3: User Story 1 - Asistente de Instalación Estándar Completo con Inno Setup (Priority: P1) 🎯 MVP

**Goal**: Deliver a standard multi-page Windows 10/11 64-bit installer (`ScreenShot-Setup.exe`) in Spanish and English with Welcome, MIT License acceptance, non-admin User Directory default, clean Additional Tasks, Summary, Progress with Rollback/Logging, Finish screen, `/VERYSILENT` support, running-app detection, and clean uninstall prompt.

**Independent Test**: Compile `build/installer.iss` with `ISCC.exe`, run `dist/ScreenShot-Setup.exe` interactively and with `/VERYSILENT`, verify all wizard pages, upgrade over an existing install, and test uninstall data-retention prompt.

### Implementation for User Story 1

- [X] T004 [P] [US1] Create commented Inno Setup 6 script (`Spanish.isl` + `English.isl`, `MinVersion=10.0`, `ArchitecturesAllowed=x64compatible`, `PrivilegesRequired=lowest`, `PrivilegesRequiredOverridesAllowed=dialog commandline`, `CloseApplications=yes`, `RestartApplications=yes`, `SetupLogging=yes`, conditional `#ifdef SignToolCmd` with RFC 3161 timestamp, all wizard pages, disk-space check, and uninstall `%APPDATA%\screenshot-rec` prompt) in build/installer.iss
- [X] T005 [US1] Create PowerShell build script running `scripts/generate-ico.js`, `pack:win`, invoking `ISCC.exe` on `build/installer.iss` with `/DMyAppVersion`, and generating `dist/SHA256SUMS.txt` in scripts/build-win-installer.ps1
- [X] T006 [P] [US1] Ensure graceful shutdown for Windows Restart Manager (`before-quit` cleanup destroying `tray` and releasing shortcuts cleanly so Inno Setup can close and restart the app during upgrades) in src/main.js

**Checkpoint**: User Story 1 is complete — professional Inno Setup wizard and silent CLI modes work end-to-end

---

## Phase 4: User Story 2 - Soporte Integrado de Actualizaciones Verificadas por SHA-256 (Priority: P1)

**Goal**: Allow users to check, verify (`SHA-256`), download over HTTPS, and install updates seamlessly from the System Tray, Editor menu, or non-intrusive startup check without telemetry.

**Independent Test**: Click `"Buscar actualizaciones..."` in the System Tray or Editor `Configuración` menu and verify HTTPS check against GitHub Releases, `settings.json` persistence, and SHA-256 validation logic.

### Implementation for User Story 2

- [X] T007 [P] [US2] Implement native HTTPS update manager persisting `%APPDATA%\screenshot-rec\settings.json` and enforcing constraints `"autoCheckUpdates: Booleano; si es true, consulta GitHub Releases una vez tras el arranque (+10 s) sin enviar telemetría"`, `"skippedVersion: Semver opcional (X.Y.Z)"`, `"lastUpdateCheckAt: Timestamp ISO-8601 (mínimo intervalo 12 horas)"`, `"tagName: Debe coincidir con /^v?\d+\.\d+\.\d+$/"`, `"installerAssetUrl / sha256SumsUrl: Debe usar esquema https://"`, and `"expectedSha256: Hexadecimal de 64 caracteres (/^[a-f0-9]{64}$/i); la instalación se aborta si no coincide con el hash local"` before launching `ScreenShot-Setup.exe /SILENT /CLOSEAPPLICATIONS /RESTARTAPPLICATIONS` in src/updater.js
- [X] T008 [US2] Wire `src/updater.js` into `app.whenReady()` startup check, add `"Buscar actualizaciones..."` and `"Buscar actualizaciones automáticamente"` checkbox to the System Tray menu, and register `check-updates` IPC listener in src/main.js
- [X] T009 [P] [US2] Expose `checkForUpdates: () => ipcRenderer.send('check-updates')` in src/preload.js and add `"Buscar actualizaciones..."` menu action in src/editor.html and src/editor.js

**Checkpoint**: User Stories 1 AND 2 work together — in-app updates download, verify SHA-256, and upgrade in-place via Inno Setup

---

## Phase 5: User Story 3 - Seguridad, Checksums SHA-256 y Preparación SignPath Foundation (Priority: P1)

**Goal**: Automate reproducible GitHub Actions builds compiling Inno Setup, running conditional Authenticode signing with timestamp, generating `SHA256SUMS.txt`, publishing formatted releases, and documenting hash verification and SignPath onboarding.

**Independent Test**: Push a version tag `v*` and verify GitHub Actions builds `ScreenShot-Setup.exe` via `ISCC.exe`, attaches `SHA256SUMS.txt` alongside all platform installers, and renders Markdown release notes.

### Implementation for User Story 3

- [X] T010 [P] [US3] Refactor workflow into platform build jobs (`windows-latest` running `ISCC.exe` + conditional `signtool.exe` with `http://timestamp.digicert.com` and SignPath template step, `macos-latest`, `ubuntu-latest`) plus a final `publish-release` job generating unified `SHA256SUMS.txt` and publishing to GitHub Releases in .github/workflows/release.yml
- [X] T011 [P] [US3] Create step-by-step guide to apply for free open-source code signing and configure SignPath Foundation in docs/SIGNPATH.md
- [X] T012 [P] [US3] Update installation guide, silent install flags (`/VERYSILENT`), `SHA256SUMS.txt` verification commands, auto-update overview, and Windows SmartScreen notice in README.md and docs/index.html

**Checkpoint**: User Story 3 is complete — CI/CD pipeline, checksums, signing hooks, and user/SignPath documentation are ready

---

## Phase 6: Polish & Cross-Cutting Concerns (incl. US4 Verification)

**Purpose**: Generate `build/icon.ico`, verify all JS syntax, and validate packaging locally

- [X] T013 Generate `build/icon.ico` via `node scripts/generate-ico.js` and run `node --check` on src/main.js, src/updater.js, src/preload.js, src/editor.js, and scripts/generate-ico.js
- [X] T014 Validate unpacked Windows packaging (`pnpm run pack:win`) and Inno Setup / `SHA256SUMS.txt` build flow per specs/005-desktop-installer-splash/quickstart.md

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: `T001` and `T002` run immediately in parallel.
- **Foundational (Phase 2)**: `T003` depends on `T001`–`T002`.
- **User Story 1 (Phase 3 - P1 🎯 MVP)**: `T004` and `T006` run in parallel; `T005` depends on `T003` and `T004`.
- **User Story 2 (Phase 4 - P1)**: `T007` and `T009` run in parallel; `T008` integrates into `src/main.js` after `T006` and `T007`.
- **User Story 3 (Phase 5 - P1)**: `T010`, `T011`, and `T012` touch independent files and can run in parallel after `T004`–`T005`.
- **Polish (Phase 6)**: `T013` -> `T014` run after Phases 3–5.

### Parallel Opportunities

- `T001` (`scripts/generate-ico.js`) and `T002` (`RELEASE_NOTES.md`) in Phase 1.
- `T004` (`build/installer.iss`), `T007` (`src/updater.js`), `T009` (`src/preload.js` + `src/editor.*`), `T011` (`docs/SIGNPATH.md`), and `T012` (`README.md` + `docs/index.html`) operate on distinct files.

---

## Parallel Example: User Stories 1, 2 & 3

```bash
# Execute core modules across separate files in parallel:
Task T004: "Create commented Inno Setup 6 script in build/installer.iss"
Task T007: "Implement HTTPS + SHA-256 update manager in src/updater.js"
Task T011: "Create SignPath Foundation onboarding guide in docs/SIGNPATH.md"
```

---

## Implementation Strategy

### Incremental Delivery

1. **Packaging Base (`T001`–`T003`)**: Generate crisp `build/icon.ico`, `RELEASE_NOTES.md`, and `pack:win` configuration.
2. **Inno Setup Wizard (`T004`–`T006`)**: Complete `build/installer.iss` with all 8 wizard views, silent install flags, rollback, and Restart Manager support.
3. **SHA-256 Auto-Updater (`T007`–`T009`)**: Add `src/updater.js` with Tray and Editor menu integration.
4. **CI/CD, Checksums & SignPath Docs (`T010`–`T014`)**: Finalize `release.yml`, `SHA256SUMS.txt`, `SIGNPATH.md`, `README.md`, and run local validation.
