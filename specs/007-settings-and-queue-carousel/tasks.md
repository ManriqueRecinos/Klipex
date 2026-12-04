---

description: "Task list for Configuraciones en Barra Flotante y Carrusel de Cola de Capturas"
---

# Tasks: Configuraciones en Barra Flotante y Carrusel de Cola de Capturas

**Input**: Design documents from `/specs/007-settings-and-queue-carousel/`  
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [ipc-settings-and-queue.md](./contracts/ipc-settings-and-queue.md)

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Preparar utilidades compartidas de idioma y estructura base

- [ ] T001 [P] Crear diccionario de traducciones ES/EN y helper `applyTranslations(lang)` en `src/i18n.js`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Infraestructura IPC y persistencia en `main.js` y `preload.js` requerida por ambas historias

- [ ] T002 Implementar lectura/escritura de `settings.json` en `app.getPath('userData')` con valores por defecto en `src/main.js`
- [ ] T003 Exponer canales IPC de `settings` (`get`, `update`, `open`, `onUpdated`) y `queue` (`list`, `open`, `edit`, `remove`, `onUpdated`) en `src/preload.js`

**Checkpoint**: Base IPC y persistencia listas para implementar US1 y US2 en paralelo.

---

## Phase 3: User Story 1 - Configuraciones desde la barra flotante (Priority: P1) 🎯 MVP

**Goal**: Permitir abrir Configuraciones desde un icono de tuerca en la barra flotante para cambiar atajo de captura, idioma y opciones visuales durante la captura.

**Independent Test**: Clic en tuerca → cambiar atajo e idioma → guardar → verificar nuevo atajo global activo y textos traducidos.

- [ ] T004 [P] [US1] Agregar botón con icono de tuerca/engranaje en `src/toolbar.html` y estilos en `src/toolbar.css`
- [ ] T005 [P] [US1] Crear vista `src/settings.html` con selector de atajo de captura (grabador de teclas), selector de idioma (`es`/`en`) y toggles de opciones de captura
- [ ] T006 [US1] Implementar handlers `settings:get`, `settings:update` (con re-registro dinámico de `globalShortcut`) y `settings:open` en `src/main.js`
- [ ] T007 [US1] Conectar `src/crop.html` a `settings:get` / `settings:updated` para respetar opciones visuales de captura (`showDimensions`, `showCrosshair`, `hideToolbarOnCapture`)
- [ ] T008 [US1] Aplicar `src/i18n.js` en `src/toolbar.html`, `src/settings.html` y `src/editor.html` al recibir `settings:updated`

**Checkpoint**: User Story 1 funcional y verificable de forma independiente.

---

## Phase 4: User Story 2 - Carrusel de imágenes en cola desde la barra flotante (Priority: P1)

**Goal**: Permitir abrir desde la barra flotante un carrusel ordenado de imágenes en cola con acciones de Editar y Eliminar al pasar el mouse.

**Independent Test**: Capturar 2+ imágenes a la cola → abrir carrusel → hover muestra Editar/Eliminar → clic abre en editor o elimina de la cola.

- [ ] T009 [P] [US2] Agregar botón de cola/carrusel (con badge de cantidad) en `src/toolbar.html` y estilos en `src/toolbar.css`
- [ ] T010 [P] [US2] Crear vista flotante `src/queue.html` con carrusel horizontal ordenado, controles anterior/siguiente y overlay `:hover` con botones **Editar** y **Eliminar**
- [ ] T011 [US2] Implementar `captureQueue` ordenado y handlers `queue:list`, `queue:open`, `queue:edit`, `queue:remove` (emitiendo `queue:updated`) en `src/main.js`
- [ ] T012 [US2] Conectar clic en imagen / botón **Editar** en `src/queue.html` para abrir `src/editor.html` con la captura seleccionada

**Checkpoint**: User Story 2 funcional y verificable de forma independiente.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Verificación integral y limpieza

- [ ] T013 Verificar flujo completo en `pnpm start` siguiendo `specs/007-settings-and-queue-carousel/quickstart.md`
- [ ] T014 Verificar que `pnpm pack:win` empaqueta sin errores las nuevas vistas (`settings.html`, `queue.html`, `i18n.js`)
- [ ] T015 [P] Actualizar versión a `1.0.2` en `package.json` y `RELEASE_NOTES.md`
- [ ] T016 Actualizar `.github/workflows/release.yml` con los nuevos estilos/formato de presentación para la release `v1.0.2` (y disparar tag `v1.0.2` al finalizar)
- [ ] T017 [P] Optimizar latencia de captura (`desktopCapturer` y carga inicial en `src/crop.html`) y reducir copias innecesarias de imágenes por IPC en `src/main.js`
- [ ] T018 [P] Optimizar fluidez de UI (transiciones GPU, `requestAnimationFrame` en redibujado/carrusel) en `src/editor.js` y `src/queue.html`
- [ ] T019 [P] Reducir tamaño del menú flotante en ~45% (dimensiones de ventana en `src/main.js` y estilos/iconos compactos en `src/toolbar.css` / `src/toolbar.html`)

---

## Dependencies & Execution Order

- **Phase 1 (T001)** → **Phase 2 (T002, T003)** → **Phase 3 (US1)** y **Phase 4 (US2)** pueden ejecutarse en paralelo → **Phase 5 (Polish)**.

## Implementation Strategy

1. Completar **Phase 1 + Phase 2** (base de `settings.json`, `i18n.js` y `preload.js`).
2. Implementar **US1** (Configuraciones) y validar atajos + idioma.
3. Implementar **US2** (Carrusel de Cola) y validar hover + edición/eliminación.
4. Ejecutar **Phase 5** (`quickstart.md` + `pnpm pack:win`).
