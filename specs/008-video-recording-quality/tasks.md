---
description: "Task list for Grabación de Video con Calidad Configurable"
---

# Tasks: Grabación de Video con Calidad Configurable

**Input**: Design documents from `/specs/008-video-recording-quality/`  
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [ipc-video-recording.md](./contracts/ipc-video-recording.md)

## Phase 1: Setup & Foundational

- [ ] T001 Agregar `videoSettings` (`resolution`, `fps`, `bitrate`, `audio`) y atajos `videoScreenShortcut` (`CommandOrControl+Shift+V`) y `videoRegionShortcut` (`Alt+V`) en `DEFAULT_SETTINGS` de `src/main.js`
- [ ] T002 Exponer canales IPC de video (`video:getSources`, `video:saveRecording`, `video:startScreen`, `video:startRegion`, `video:stop`, `video:onStatus`) en `src/preload.js`

## Phase 2: User Story 1 - Grabar pantalla y zona recortada (Priority: P1)

- [ ] T003 [P] [US1] Crear ventana oculta `src/recorder.html` con `desktopCapturer` + `MediaRecorder` (`.webm`), soporte de recorte de región vía `<canvas>` y audio opcional
- [ ] T004 [P] [US1] Agregar botón de **Grabar / Detener** con temporizador e indicador de estado en `src/toolbar.html` y `src/toolbar.css`
- [ ] T005 [US1] Implementar handlers en `src/main.js` para selección de monitor (`picker.html`), selección de zona (`crop.html` en modo región de video), atajos globales y guardado en `Videos/Klipex`

## Phase 3: User Story 2 - Configuración de calidad y atajos (Priority: P1)

- [ ] T006 [P] [US2] Agregar pestaña **Video** (resolución `720p`/`1080p`/`native`, FPS `15`/`30`/`60`, bitrate `low`/`medium`/`high`, audio) en `src/settings.html`
- [ ] T007 [P] [US2] Agregar campos de atajo para **Grabar pantalla** y **Grabar zona recortada** en la pestaña **Atajos** de `src/settings.html`

## Phase 4: Polish & Verification

- [ ] T008 Verificar sintaxis con `node --check src/main.js src/preload.js` y probar ambos modos de grabación siguiendo `specs/008-video-recording-quality/quickstart.md`
