---
description: "Task list for OCR, Cola Persistente, Tests y Mejoras Visuales/Editor"
---

# Tasks: OCR, Cola Persistente, Tests y Mejoras Visuales/Editor

**Input**: Design documents from `/specs/010-ocr-persistent-queue-tests/`  
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [ipc-ocr-and-queue.md](./contracts/ipc-ocr-and-queue.md)

## Phase 1: Setup & Global Theme

- [ ] T001 [P] Cambiar `--font-sans` a `Arial, Helvetica, sans-serif` y agregar estilos globales de scrollbar personalizado (`::-webkit-scrollbar`) en `src/theme.css`

## Phase 2: User Story 1 - OCR en Captura y Editor (Priority: P1)

- [ ] T002 Exponer `extractTextOcr(dataUrl)` en `src/preload.js` y agregar handler `ocr:extract` usando `Windows.Media.Ocr` (PowerShell) + `clipboard.writeText` en `src/main.js`
- [ ] T003 [P] Agregar botón **OCR (Copiar texto)** en `src/crop.html` y en `src/editor.html`

## Phase 3: User Story 2 - Cola Persistente en Disco (Priority: P1)

- [ ] T004 Implementar guardado y carga automática de `captureQueue` en `userData/queue-cache/` (`queue.json` + `.png`) en `src/main.js`

## Phase 4: Mejoras en Editor (`editor.html`, `editor.js`, `crop.html`)

- [ ] T005 [P] Agregar desplazamiento horizontal con `Shift + Scroll` en la barra de herramientas de `src/editor.html` / `src/editor.css`
- [ ] T006 [P] Agregar herramienta **Línea** (`line`) en `src/editor.html`, `src/editor.js` y `src/crop.html`
- [ ] T007 [P] Soportar saltos de línea con `Ctrl + Enter` en textos y renderizado multilínea en `<canvas>` en `src/editor.js` y `src/crop.html`

## Phase 5: User Story 3 - Tests Automatizados & Verificación (Priority: P2)

- [ ] T008 Crear suite `tests/core.test.js` con `node --test` y agregar `"test": "node --test tests/*.test.js"` en `package.json`
- [ ] T009 Ejecutar `pnpm test` y `node --check` sobre los archivos modificados
