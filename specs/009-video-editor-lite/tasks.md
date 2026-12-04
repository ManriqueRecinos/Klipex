---
description: "Task list for Editor de Video Lite (Timeline + Anotaciones por Tiempo)"
---

# Tasks: Editor de Video Lite

**Input**: Design documents from `/specs/009-video-editor-lite/`  
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [ipc-video-editor.md](./contracts/ipc-video-editor.md)

## Phase 1: Setup & Foundational

- [ ] T001 Exponer `openVideoEditor(cachePath)` en `src/preload.js` y agregar handler `video:open-editor` en `src/main.js`
- [ ] T002 Agregar botón **Editar en Timeline** en `src/video-preview.html` para abrir `src/video-editor.html`

## Phase 2: User Story 1 - Timeline y anotaciones por tiempo (Priority: P1)

- [ ] T003 [P] [US1] Crear vista `src/video-editor.html` con barra de herramientas (Flecha, Recuadro, Texto, Desenfoque, Color), reproductor + `<canvas>` overlay y contenedor de timeline
- [ ] T004 [US1] Implementar `src/video-editor.js` con loop `requestAnimationFrame` sincronizado a `video.currentTime` para dibujar solo las capas activas (`startTime <= t <= endTime`)
- [ ] T005 [US1] Implementar pistas interactivas en el timeline para ajustar `startTime`, `endTime` y eliminar capas

## Phase 3: User Story 2 - Exportar video editado (Priority: P1)

- [ ] T006 [US2] Implementar exportación nativa en `src/video-editor.js` usando `<canvas>` + `captureStream()` + `MediaRecorder` hacia `saveVideoRecording` / `saveVideoFinal`

## Phase 4: Polish & Verification

- [ ] T007 Verificar sintaxis con `node --check src/main.js src/preload.js src/video-editor.js` y probar flujo completo según `specs/009-video-editor-lite/quickstart.md`
