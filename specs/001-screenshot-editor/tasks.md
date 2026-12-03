# Tasks: ScreenShot — Aplicación de Captura y Anotación estilo ScreenRec

**Input**: Design documents from `specs/001-screenshot-editor/`
**Prerequisites**: `plan.md` (required), `spec.md` (required)

## Phase 1: Setup & Base Electron (Shared Infrastructure)

- [x] T001 Crear `package.json` con Electron `^35.0.0` y script `start` en `/home/antigravity/ManriqueRecinos/ScreenShot/package.json`
- [x] T002 [P] Crear `.gitignore` excluyendo `node_modules/`, `dist/` y logs en `/home/antigravity/ManriqueRecinos/ScreenShot/.gitignore`
- [x] T003 Crear puente seguro `contextBridge` en `/home/antigravity/ManriqueRecinos/ScreenShot/src/preload.js`

---

## Phase 2: User Story 1 — Barra Flotante Minimalista y Captura Rápida (Priority: P1)

**Goal**: Barra flotante siempre visible estilo ScreenRec + atajo global `Ctrl+Shift+S` para capturar pantalla.

- [x] T004 [US1] Implementar proceso principal en `src/main.js` (ventana flotante `alwaysOnTop`, `transparent`, `frame: false`, atajo global `CommandOrControl+Shift+S` y captura vía `desktopCapturer`)
- [x] T005 [P] [US1] Crear interfaz de barra flotante en `src/toolbar.html`
- [x] T006 [P] [US1] Crear estilos glassmorphic de barra flotante en `src/toolbar.css`

---

## Phase 3: User Story 2 — Editor de Anotaciones sobre Captura (Priority: P1)

**Goal**: Editor en `<canvas>` con herramientas de Flecha, Rectángulo, Texto, Lápiz libre, Resaltador, colores, grosor y Deshacer.

- [x] T007 [US2] Crear estructura HTML del editor con barra superior de herramientas y lienzo `<canvas>` en `src/editor.html`
- [x] T008 [P] [US2] Crear estilos oscuros y barra de herramientas del editor en `src/editor.css`
- [x] T009 [US2] Implementar motor de dibujo en `src/editor.js` (carga de imagen base, herramientas Flecha, Rectángulo, Texto, Lápiz libre, Resaltador, selector de color, grosor y pila de Deshacer `Ctrl+Z` / Limpiar)

---

## Phase 4: User Story 3 — Exportación Instantánea (Portapapeles y PNG) (Priority: P1)

**Goal**: Copiar la captura anotada al portapapeles o guardarla como archivo `.png` con un clic.

- [x] T010 [US3] Conectar botones **Copiar** y **Guardar PNG** en `src/editor.js` con `window.electronAPI.copyImage` y `window.electronAPI.saveImage` (y feedback visual tipo toast)
- [x] T011 [US3] Agregar atajos de teclado en el editor (`Ctrl+C` copiar, `Ctrl+S` guardar, `Esc` cerrar) en `src/editor.js`

---

## Phase 5: Instalación y Verificación

- [x] T012 Instalar dependencias ejecutando `npm install` en `/home/antigravity/ManriqueRecinos/ScreenShot`
- [x] T013 Verificar sintaxis de todos los scripts (`node --check src/main.js src/preload.js src/editor.js`)
- [x] T014 Hacer commit y push de la implementación completa
