---
description: "Task list for 006-v101-zoom-step-favicon implementation"
---

# Tasks: Klipex v1.0.1 — Numeración Inteligente, Lupa/Zoom y Favicon Web

**Input**: Design documents from `/specs/006-v101-zoom-step-favicon/`

## Phase 1: User Story 1 — Numeración Inteligente (`1, 2, 3...`) (Priority: P1) 🎯 MVP

- [X] T001 [P] [US1] Replace `stepCounter++` with `getNextStepNumber(annotations)` (smallest positive integer `>= 1` not present among `type === 'step'` items) in src/crop.html
- [X] T002 [P] [US1] Replace `stepCounter++` with `getNextStepNumber(annotations)` across step creation and `clearAnnotations()` in src/editor.js

## Phase 2: User Story 2 — Lupa / Zoom de Precisión en `Alt + S` (Priority: P1)

- [X] T003 [US2] Add Magnifier (`#btn-zoom`) button to `#floating-toolbar` cycling `1x -> 1.5x -> 2x -> 3x -> 1x` plus `Ctrl + wheel` zoom and `Shift + wheel` / `wheel` panning inside `selBox` while keeping `toCanvas(cx, cy)` and `exportCroppedDataUrl()` 1:1 accurate in src/crop.html

## Phase 3: User Story 3 — Zoom Anclado al Cursor y Paneo en `Ctrl + Shift + S` (Priority: P1)

- [X] T004 [P] [US3] Update `.canvas-stage` and `.canvas-wrapper` layout rules in src/editor.css to support smooth scrollable zooming without clipping
- [X] T005 [US3] Implement `Ctrl + wheel` cursor-anchored zoom (`0.25x..5.0x` adjusting `scrollLeft`/`scrollTop` to keep the pixel under `(e.clientX, e.clientY)` stationary), `Shift + wheel` horizontal panning, and `Ctrl + 0` reset in src/editor.js

## Phase 4: User Story 4 — Favicon Recortado y Versión `1.0.1` (Priority: P2)

- [X] T006 [P] [US4] Extend `scripts/generate-ico.js` (or generate directly) to output cropped `docs/favicon.png` (`64x64`) and update `<link rel="icon">` in docs/index.html
- [X] T007 [P] [US4] Bump version to `1.0.1` in package.json, README.md, docs/index.html, and add `v1.0.1` section to RELEASE_NOTES.md

## Phase 5: User Story 5 — Cola de Capturas en Memoria (Priority: P1)

- [X] T009 [P] [US5] Implement in-memory `captureQueue` (`queue-add`, `queue-remove`, `queue-clear`, `queue-sync`) in `src/main.js` and expose queue IPC methods in `src/preload.js`
- [X] T010 [P] [US5] Add `+ Cola` button to `#floating-toolbar` in `src/crop.html` to push the cropped capture (with current annotations) into memory queue without opening disk dialogs
- [X] T011 [US5] Add compact thumbnail queue strip in `src/editor.html`, `src/editor.css`, and `src/editor.js` allowing switching between queued captures, preserving per-capture annotations in memory, copying (`Ctrl+C`), and removing items (`×`)

## Phase 6: Polish & Verification

- [X] T012 Run `node --check` on src/main.js, src/editor.js, and scripts/generate-ico.js, and validate all scenarios in specs/006-v101-zoom-step-favicon/quickstart.md
