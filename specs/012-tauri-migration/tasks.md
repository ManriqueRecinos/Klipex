---
description: "Task list for 012-tauri-migration (Electron → Tauri 2)"
---

# Tasks: Migración de Electron a Tauri 2

**Input**: `/specs/012-tauri-migration/` — `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: `cargo test --lib` (core: actualizador, delta, ajustes, cola, video, reportes, fechas), `node --test tests/*.test.js` (vistas, idiomas, atajos, OCR), prueba manual en equipo real e instalación local.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup (base Tauri)
- [X] T001 Crear `src-tauri/` (Cargo.toml, tauri.conf.json, build.rs, main.rs, iconos) con ventanas sin marco y bandeja
- [X] T002 [P] Puente `src-tauri/bridge.js` que expone `window.electronAPI` sobre `ipc_send` / `ipc_invoke`
- [X] T003 [P] `scripts/tauri-prepare.js`: copiar vistas a `tauri-dist/` sin CSP propia y generar `gen/tray-i18n.json`
- [X] T004 Capabilities por ventana en `src-tauri/capabilities/default.json`

## Phase 2: Foundational (paridad del proceso principal)
- [X] T005 Estado global y ventanas (`app/state.rs`, `app/windows.rs`) con mensajes pendientes `__pull`
- [X] T006 [P] Ajustes y cola validados y persistentes (`core/store.rs`) con tests
- [X] T007 [P] Capturas, portapapeles y OCR de Windows (`core/native.rs`)
- [X] T008 IPC con validación por canal y ventana (`app/ipc.rs`)
- [X] T009 Atajos globales y acciones (`app/settings.rs`), bandeja (`app/tray.rs`), inicio y única instancia (`lib.rs`)

## Phase 3: User Story 1 — Misma app, más ligera (P1)
- [X] T010 [US1] Recorte, pantalla completa, selector, editor y cola (`features/capture.rs`)
- [X] T011 [US1] Barra flotante en el monitor principal con cualquier escala (`app/toolbar.rs::place_toolbar`)
- [X] T012 [US1] `window.close()` de WebView2 → `window:close`; tamaño mínimo de ventanas fijas
- [X] T013 [US1] Logo en Ajustes, inicio y actualización (`src/assets/logo.png`)
- [X] T014 [US1] Icono de Klipex en el instalador NSIS (`bundle.windows.nsis.installerIcon`)
- [X] T015 [US1] Reporte de errores en Rust (`core/bug.rs`) con tests

## Phase 4: User Story 2 — Video nativo (P1)
- [X] T016 [US2] Captura WGC + Media Foundation H.264/MP4 con recorte, escalado y ritmo constante (`core/video.rs`)
- [X] T017 [US2] Audio del sistema por WASAPI loopback, sincronizado con silencio
- [X] T018 [US2] Flujo de grabación: zona, indicador, cuenta atrás, pausa, F9/F10/F11/Esc (`features/recording.rs`)
- [X] T019 [US2] Protocolo `klipex-media` con Range y CORS; comando binario `video_export`
- [X] T020 [P] [US2] Stubs de video, OCR y actualización para macOS y Linux

## Phase 5: User Story 3 — Actualización con solo los cambios (P1)
- [X] T021 [US3] Manifiesto esquema 2 firmado, plan de descarga y delta bsdiff (`core/update.rs`) con tests
- [X] T022 [US3] Normalizar la marca `__TAURI_BUNDLE_TYPE_VAR_` (exe instalado vs portable)
- [X] T023 [US3] Script de sustitución y reapertura; versión en "Aplicaciones instaladas"
- [X] T024 [US3] Ventana: Omitir esta versión / Ver versión en GitHub / Instalar versión (`src/update/update.js`)
- [X] T025 [US3] Bandeja: Buscar actualizaciones…, y búsqueda inmediata al activar la automática
- [X] T026 [US3] CI: `examples/make_delta.rs`, `scripts/delta-base.js`, `scripts/sign-manifest.js` (esquema 2)
- [X] T027 [US3] Prueba real: 1.0.0 instalada → 1.0.1 por delta de 279 bytes, reabierta y registrada

## Phase 6: User Story 4 — Proyecto ordenado (P2)
- [X] T028 [US4] Eliminar Electron: `src/main`, `src/preload`, vista `recorder`, `build/`, electron-builder, Inno Setup y sus tests
- [X] T029 [US4] Capas Rust `app/`, `features/`, `core/` + `prelude.rs`; visibilidad mínima; comentarios breves
- [X] T030 [US4] `src/renderer` → `src/`; logo en `src/assets/`
- [X] T031 [P] [US4] Tests de vistas adaptados; job de Rust en `ci.yml`; clippy sin avisos
- [X] T032 [P] [US4] README, SECURITY, RELEASE_NOTES y la página de descargas actualizados

## Phase 7: Release
- [X] T033 Fusionar `feat/tauri-migration` en `dev`
- [X] T034 Workflow `release.yml` con etiquetas `vX.Y.Z`: Windows (NSIS + portable), Linux (AppImage), macOS (dmg universal)
- [X] T035 Borrar todas las releases y etiquetas anteriores (Electron y `tauri-v*`)
- [X] T036 Publicar `v1.0.0` desde `dev`

## Phase 8: v1.0.1 (primera actualización por delta)
- [X] T039 [P] Texto multilínea en recorte y editor: Ctrl/Shift+Enter salto de línea, Enter confirma (`src/shared/multiline-text.js`)
- [X] T040 [P] Barra lateral ajustada a su contenido y contraíble en un botón (hover abre, clic fija) (`src/toolbar`, `app/toolbar.rs::resize_toolbar`)
- [X] T041 Publicar `v1.0.1` y actualizar la 1.0.0 oficial instalada por delta

## Pendiente
- [ ] T037 Grabación de video, OCR y actualización automática en macOS y Linux
- [ ] T038 Firma de código (SignPath / notarización de Apple)
