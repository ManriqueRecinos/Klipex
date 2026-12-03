---
description: "Task list for 004-fix-preload-crop implementation"
---

# Tasks: Corrección de Preload Sandboxed y Renderizado de Captura (`Alt + S`)

**Input**: Design documents from `/specs/004-fix-preload-crop/`

**Prerequisites**: `plan.md` (required), `spec.md` (required for user stories), `research.md`, `data-model.md`, `contracts/ipc-contracts.md`, `quickstart.md`

**Tests**: No automated test suite requested in `spec.md`; syntax validation (`node --check`) and interactive validation (`quickstart.md`) included in Polish phase.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (`US1`, `US2`, `US3`)
- Exact file paths are included in all descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Verify baseline state and runtime configuration before applying IPC/window fixes

- [X] T001 Verify baseline window configuration and Electron version metadata in package.json and src/main.js

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core `BrowserWindow` security/arguments helper required by all user stories

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T002 Create shared `createWebPreferences()` helper returning `preload`, `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and `additionalArguments: ['--app-version=' + app.getVersion()]` in src/main.js

**Checkpoint**: Foundation ready - user story implementation can now begin

---

## Phase 3: User Story 1 - Puente IPC Funcional bajo Sandbox de Electron 42 (Priority: P1) 🎯 MVP

**Goal**: Restore `window.electronAPI` across all windows under Electron 42 default `sandbox: true` without filesystem `require()` calls while preserving `version` and `platform`.

**Independent Test**: Run `pnpm start`, verify zero preload errors in console, click Minimize/Quit on `toolbarWindow`, and open `editorWindow` (`Ctrl+Shift+S`) to confirm `v1.0.0` renders in `#app-version`.

### Implementation for User Story 1

- [X] T003 [P] [US1] Remove `require('../package.json')` and parse `--app-version=` from `process.argv` enforcing constraint "Semver no vacío (fallback: '1.0.0'); prohibido usar require('../package.json')" alongside `platform` (`'win32' | 'darwin' | 'linux'`) in src/preload.js
- [X] T004 [US1] Replace inline `webPreferences` blocks with `createWebPreferences()` across `createToolbarWindow()`, `openEditorWindow()`, `startRegionCapture()`, and `startFullScreenCapture()` in src/main.js

**Checkpoint**: User Story 1 is functional — `window.electronAPI` works in all 4 windows under sandboxed preload

---

## Phase 4: User Story 2 - Selección y Cierre Confiables en Captura por Recorte (`Alt + S`) (Priority: P1)

**Goal**: Ensure `Alt + S` displays the captured screen without black flashes, allows dragging a selection box and annotating, and guarantees `Escape` always closes `cropWindow` without locking the desktop.

**Independent Test**: Press `Alt + S`, confirm frozen desktop appears immediately without black screen, drag a region >= 12x12px to reveal `#floating-toolbar`, and press `Escape` to cancel cleanly.

### Implementation for User Story 2

- [X] T005 [P] [US2] Expose `notifyCropReady: () => ipcRenderer.send('crop-ready')` and validate `dataUrl` constraint ("dataUrl debe comenzar con data:image/png;base64,") inside `onCropInit` in src/preload.js
- [X] T006 [P] [US2] Emit `window.electronAPI.notifyCropReady()` inside `requestAnimationFrame` after `bgCtx.drawImage(img, 0, 0)` in `img.onload` and guard `window.electronAPI` calls so `Escape` listener always registers in src/crop.html
- [X] T007 [US2] Configure `cropWindow` with `show: false`, `transparent: false`, and `backgroundColor: '#081f2b'`, defer `cropWindow.show()` and `cropWindow.focus()` until `crop-ready` IPC (with 350ms fallback timeout), and add main-process `before-input-event` `Escape` failsafe in src/main.js

**Checkpoint**: User Stories 1 AND 2 both work independently — `Alt + S` selection, inline annotations, and `Escape` cancellation work reliably

---

## Phase 5: User Story 3 - Composición Transparente Limpia en Windows (Priority: P2)

**Goal**: Restore hardware acceleration for crisp transparent composition on `toolbarWindow` and align toolbar capture button tooltip with its actual action.

**Independent Test**: Launch app on Windows, confirm `toolbarWindow` renders transparent edges without black border artifacts, and hover `#btn-capture` to see `"Capturar recorte (Alt+S)"`.

### Implementation for User Story 3

- [X] T008 [P] [US3] Remove `app.disableHardwareAcceleration()` call from startup section in src/main.js
- [X] T009 [P] [US3] Update `#btn-capture` `title` attribute to `"Capturar recorte (Alt+S)"` in src/toolbar.html

**Checkpoint**: All user stories (US1, US2, US3) are independently functional

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final syntax verification and end-to-end validation readiness

- [X] T010 Run `node --check` syntax validation on src/main.js, src/preload.js, and src/editor.js
- [X] T011 Validate startup and runtime behavior against scenarios in specs/004-fix-preload-crop/quickstart.md

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — starts immediately (`T001`).
- **Foundational (Phase 2)**: Depends on Setup — `T002` blocks User Stories `US1` and `US2`.
- **User Story 1 (Phase 3 - P1 🎯 MVP)**: Depends on `T002`. Restores `window.electronAPI`.
- **User Story 2 (Phase 4 - P1)**: Depends on `US1` (`window.electronAPI` working) to complete `crop-ready` handshake.
- **User Story 3 (Phase 5 - P2)**: Can run after Phase 2 (`T009` has zero dependencies on `main.js`; `T008` edits top of `src/main.js`).
- **Polish (Phase 6)**: Depends on Phases 3–5 completion.

### Parallel Opportunities

- `T003` (`src/preload.js`) can run in parallel with `T004` (`src/main.js`) once `T002` contract is defined.
- `T005` (`src/preload.js`) and `T006` (`src/crop.html`) can run in parallel before wiring `T007` (`src/main.js`).
- `T009` (`src/toolbar.html`) can run in parallel with any task in `src/main.js` or `src/preload.js`.

---

## Parallel Example: User Story 2

```bash
# Execute renderer & preload changes in parallel across separate files:
Task T005: "Expose notifyCropReady and validate dataUrl prefix in src/preload.js"
Task T006: "Emit notifyCropReady after bgCtx.drawImage in src/crop.html"
```

---

## Implementation Strategy

### MVP First (User Story 1 + User Story 2)

1. Complete Phase 1 (`T001`) and Phase 2 (`T002`).
2. Complete Phase 3 (`T003`–`T004`) to restore `window.electronAPI` across the entire app.
3. Complete Phase 4 (`T005`–`T007`) to fix `Alt + S` selection, eliminate black screen, and guarantee `Escape` safety.
4. Complete Phase 5 (`T008`–`T009`) and Phase 6 (`T010`–`T011`) to polish GPU composition, tooltip, and verify syntax.
