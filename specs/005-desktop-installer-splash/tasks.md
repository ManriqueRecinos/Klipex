---
description: "Task list for 005-desktop-installer-splash implementation"
---

# Tasks: Instalador de Escritorio, Segundo Plano, Splash Screen y Sitio de Descarga

**Input**: Design documents from `/specs/005-desktop-installer-splash/`

**Prerequisites**: `plan.md` (required), `spec.md` (required for user stories), `research.md`, `data-model.md`, `contracts/installer-and-lifecycle.md`, `quickstart.md`

**Tests**: Syntax checks (`node --check`) and packaging/installer verification (`pnpm dist:win` + `quickstart.md`) included in Polish phase.

**Organization**: Tasks are grouped by user story (`US1`–`US4`) to enable independent implementation and testing of each increment.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (`US1`, `US2`, `US3`, `US4`)
- Exact file paths are included in all descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Prepare shared icon resolution and web distribution directory

- [X] T001 Create `docs/` directory and copy official 1024x1024 icon from assets/logo.png to docs/logo.png

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Ensure `assets/**/*` is bundled in packaged builds and create shared icon helper in `src/main.js`

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T002 [P] Add `"assets/**/*"` to `build.files` and set `"icon": "assets/logo.png"` in package.json
- [X] T003 [P] Add `getAppIconPath()` helper resolving `path.join(__dirname, '..', 'assets', 'logo.png')` and pass `icon: getAppIconPath()` to `BrowserWindow` constructors in src/main.js

**Checkpoint**: Foundation ready - packaged builds and runtime windows have guaranteed access to `assets/logo.png`

---

## Phase 3: User Story 1 - Pantalla de Carga (Splash Screen) con Logo y Nombre al Iniciar (Priority: P1) 🎯 MVP

**Goal**: Show a centered frameless splash screen (`380x260`) displaying the official logo, app name **ScreenShot**, version, and animated progress bar while `toolbarWindow` loads, transitioning smoothly unless launched with `--hidden`.

**Independent Test**: Run `pnpm start`, verify `splashWindow` appears immediately centered with logo, **ScreenShot** title, `v1.0.0`, and animated loading bar, then closes after ~1.4s revealing `toolbarWindow`. Run `npx electron . --hidden` and verify neither splash nor toolbar opens visually while shortcuts remain active.

### Implementation for User Story 1

- [X] T004 [P] [US1] Create frameless splash view (`380x260`) using `src/theme.css`, displaying `../assets/logo.png` (`72x72`), title `ScreenShot`, dynamic `window.electronAPI.version`, status text `"Iniciando entorno de captura..."`, and animated progress bar in src/splash.html
- [X] T005 [US1] Update `createToolbarWindow({ show = true })` to support deferred visibility and return a `did-finish-load` promise in src/main.js
- [X] T006 [US1] Implement `createSplashWindow()` (`380x260`, `frame: false`, `center: true`, `alwaysOnTop: true`, `skipTaskbar: true`, `backgroundColor: '#081f2b'`) and orchestrate startup in `app.whenReady()` enforcing constraints "isHiddenStartup: Si es true, omitir splashWindow y mantener toolbarWindow oculta en el System Tray" and "splashMinDurationMs: Entero en rango 1000..2000; splashWindow se cierra cuando se cumplen tanto toolbarWindow did-finish-load como splashMinDurationMs" (`1400`) in src/main.js

**Checkpoint**: User Story 1 is complete — branded splash screen loads cleanly and transitions to `toolbarWindow`

---

## Phase 4: User Story 2 - Ciclo de Vida Real en Segundo Plano e Instancia Única (Priority: P1)

**Goal**: Run reliably as a single-instance background utility in the System Tray without duplicate-process cache errors, accidental exits on window close, and with optional OS login startup.

**Independent Test**: With `pnpm start` running and minimized to System Tray, run `pnpm start` in a second terminal: confirm zero cache errors and that the existing `toolbarWindow` restores and focuses. Close `editorWindow` and hide `toolbarWindow`, then press `Alt+S` to confirm background capture still works.

### Implementation for User Story 2

- [X] T007 [US2] Implement `app.requestSingleInstanceLock()` at startup enforcing constraint "Si es false, ejecutar app.quit() inmediatamente sin inicializar ventanas ni atajos" and handle `app.on('second-instance')` to show and focus `toolbarWindow` in src/main.js
- [X] T008 [US2] Update `app.on('window-all-closed')` to keep the background process alive in the System Tray across Windows, macOS, and Linux until explicit quit (`Salir`) in src/main.js
- [X] T009 [US2] Upgrade `createTray()` to use `assets/logo.png` resized (`16x16`) on Windows/Linux (preserving template icon on macOS) and add `"Iniciar con el sistema"` checkbox item enforcing constraint "Disponible en win32 y darwin cuando app.isPackaged === true (deshabilitado con nota en modo dev para no registrar electron.exe)" calling `app.setLoginItemSettings({ openAtLogin, args: ['--hidden'] })` in src/main.js

**Checkpoint**: User Stories 1 AND 2 work together — single-instance background tray lifecycle is rock-solid

---

## Phase 5: User Story 3 - Instalador Todo-en-Uno con Asistente e Icono Oficial (Priority: P1)

**Goal**: Produce single-file desktop installers (`ScreenShot-Setup.exe`, `ScreenShot-Portable.exe`, `.dmg`, `.AppImage`) with interactive NSIS wizard, official icon, shortcuts, and predictable GitHub Release URLs.

**Independent Test**: Run `pnpm dist:win` and verify `dist/ScreenShot-Setup.exe` and `dist/ScreenShot-Portable.exe` are generated cleanly with the official icon and launch the splash screen upon finishing installation.

### Implementation for User Story 3

- [X] T010 [P] [US3] Configure `build.nsis` (`oneClick: false`, `perMachine: false`, `allowToChangeInstallationDirectory: true`, `createDesktopShortcut: true`, `createStartMenuShortcut: true`, `shortcutName: "ScreenShot"`, `runAfterFinish: true`, `artifactName: "ScreenShot-Setup.${ext}"`), `build.portable` (`artifactName: "ScreenShot-Portable.${ext}"`), and predictable `artifactName` values for `mac` (`ScreenShot-macOS-${arch}.${ext}`) and `linux` (`ScreenShot-Linux-${arch}.${ext}`) in package.json
- [X] T011 [P] [US3] Verify and update release asset globs (`dist/*.exe`, `dist/*.dmg`, `dist/*.zip`, `dist/*.AppImage`) so only final installer/portable artifacts (excluding NSIS `*.blockmap` or builder temp files) upload cleanly in .github/workflows/release.yml

**Checkpoint**: User Story 3 is complete — interactive desktop installer builds into a single distributable `.exe`

---

## Phase 6: User Story 4 - Sitio Web de Descarga Directa y Enlaces en Repositorio (Priority: P2)

**Goal**: Provide a polished static download website (`docs/index.html`) deployed via GitHub Pages plus direct installer links in `README.md`.

**Independent Test**: Open `docs/index.html` in a browser on Windows and verify the primary CTA button highlights **Descargar Instalador para Windows (`ScreenShot-Setup.exe`)** pointing to `/releases/latest/download/ScreenShot-Setup.exe`, alongside cards for macOS, Linux, and Windows Portable.

### Implementation for User Story 4

- [X] T012 [P] [US4] Create responsive download landing page using ScreenShot brand palette (`#081f2b`, `#3499cb`, `#d9eaf2`), `logo.png`, OS auto-detection (`Win`/`Mac`/`Linux`), direct `/releases/latest/download/...` buttons, feature highlights, and shortcut reference in docs/index.html
- [X] T013 [P] [US4] Create automated GitHub Pages deployment workflow publishing `docs/` on pushes to `main` in .github/workflows/pages.yml
- [X] T014 [P] [US4] Update direct installer download links (`ScreenShot-Setup.exe`, macOS `.dmg`, Linux `.AppImage`, website URL) and background/splash feature documentation in README.md

**Checkpoint**: All user stories (`US1`–`US4`) are complete and independently testable

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Final syntax verification, real Windows installer packaging test, and quickstart validation

- [X] T015 Run `node --check` syntax validation on src/main.js, src/preload.js, and src/editor.js
- [X] T016 Build Windows installer locally (`pnpm dist:win`) to verify `dist/ScreenShot-Setup.exe` and `dist/ScreenShot-Portable.exe` package without errors per specs/005-desktop-installer-splash/quickstart.md

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Starts immediately (`T001`).
- **Foundational (Phase 2)**: `T002` and `T003` run in parallel and unblock `US1`–`US3`.
- **User Story 1 (Phase 3 - P1 🎯 MVP)**: Depends on Phase 2 (`T004` runs in parallel before `T005`–`T006`).
- **User Story 2 (Phase 4 - P1)**: Sequential with `US1` inside `src/main.js` (`T007`–`T009`).
- **User Story 3 (Phase 5 - P1)**: Depends on `T002`; `T010` (`package.json`) and `T011` (`release.yml`) can run in parallel with `US1`/`US2`.
- **User Story 4 (Phase 6 - P2)**: Depends only on `T001`; `T012`, `T013`, and `T014` touch distinct files (`docs/index.html`, `.github/workflows/pages.yml`, `README.md`) and can all run in parallel.
- **Polish (Phase 7)**: Depends on Phases 3–6 completion (`T015` -> `T016`).

### Parallel Opportunities

- `T002` (`package.json`) and `T003` (`src/main.js`) in Phase 2.
- `T004` (`src/splash.html`), `T010` (`package.json`), `T011` (`.github/workflows/release.yml`), `T012` (`docs/index.html`), `T013` (`.github/workflows/pages.yml`), and `T014` (`README.md`) all operate on independent files and can be executed in parallel batches.

---

## Parallel Example: User Stories 3 & 4

```bash
# Execute packaging & web distribution tasks in parallel across separate files:
Task T010: "Configure NSIS interactive installer and artifact names in package.json"
Task T012: "Create OS-detecting download landing page in docs/index.html"
Task T013: "Create GitHub Pages deployment workflow in .github/workflows/pages.yml"
Task T014: "Update direct download links in README.md"
```

---

## Implementation Strategy

### Incremental Delivery

1. **Foundation (`T001`–`T003`)**: Bundle `assets/logo.png` and prepare `docs/logo.png`.
2. **Splash & Background Core (`T004`–`T009`)**: Deliver startup splash screen, single-instance lock, persistent System Tray, and login auto-start.
3. **Installer & Web Distribution (`T010`–`T014`)**: Configure NSIS setup wizard (`ScreenShot-Setup.exe`), GitHub Release globs, and GitHub Pages download site.
4. **Verification (`T015`–`T016`)**: Syntax check and build real Windows installer in `dist/`.
