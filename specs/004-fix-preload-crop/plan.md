# Implementation Plan: Corrección de Preload Sandboxed y Renderizado de Captura (`Alt + S`)

**Branch**: `004-fix-preload-crop` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-fix-preload-crop/spec.md`

## Summary

Corregir el fallo crítico en Electron 42 donde `require('../package.json')` dentro de `src/preload.js` rompe la carga del script de precarga bajo `sandbox: true`, dejando `window.electronAPI` indefinido e impidiendo seleccionar regiones o cerrar con `Escape` en `Alt + S`. El plan reemplaza la lectura por archivo con `webPreferences.additionalArguments` (`--app-version`), sincroniza la apertura de `cropWindow` mediante confirmación IPC `crop-ready` tras pintar `#bg-canvas` (eliminando la pantalla negra), restaura la aceleración por hardware y añade un cierre de emergencia en `main.js` para evitar bloqueos de pantalla en modo `screen-saver`.

## Technical Context

**Language/Version**: JavaScript (ES2022 / CommonJS en Main y Preload, ES2022 DOM en Renderers), Node.js 18+  
**Primary Dependencies**: `electron` (`^42.11.18`), `electron-builder` (`^26.0.12`), Lucide Icons local (`src/vendor/lucide.min.js`)  
**Storage**: N/A (capturas 100% en memoria; exportación bajo demanda a portapapeles o archivo PNG)  
**Testing**: Validación de sintaxis con `node --check src/main.js` y `node --check src/preload.js` + pruebas interactivas E2E definidas en `quickstart.md`  
**Target Platform**: Windows 10/11 (`win32`), macOS (`darwin`), Linux (`linux`)  
**Project Type**: `desktop-app` (Electron)  
**Performance Goals**: Apertura visual de `cropWindow` < 250 ms tras captura sin parpadeo negro; trazado de anotaciones a 60 fps con aceleración GPU activa  
**Constraints**: Mantener `contextIsolation: true`, `nodeIntegration: false` y `sandbox: true` en todas las ventanas; funcionamiento 100% offline  
**Scale/Scope**: 4 archivos impactados en `src/` (`preload.js`, `main.js`, `crop.html`, `toolbar.html`)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Estado de `.specify/memory/constitution.md`**: Contiene únicamente placeholders de plantilla sin reglas normativas activas (`[PROJECT_NAME]`, `[PRINCIPLE_1_NAME]`).
- **Evaluación Pre-Fase 0 y Post-Fase 1**: **PASS** (sin violaciones de constitución; además, la solución preserva el aislamiento de seguridad recomendado por Electron `sandbox: true` + `contextIsolation: true` y mantiene simplicidad sin dependencias externas).

## Project Structure

### Documentation (this feature)

```text
specs/004-fix-preload-crop/
├── spec.md              # Especificación funcional del fix
├── plan.md              # Este plan de implementación
├── research.md          # Fase 0: Decisiones técnicas (sandbox, crop-ready, GPU, Escape)
├── data-model.md        # Fase 1: Modelo de contexto IPC y máquina de estados de cropWindow
├── quickstart.md        # Fase 1: Guía de validación end-to-end
└── contracts/
    └── ipc-contracts.md # Fase 1: Contratos IPC y webPreferences
```

### Source Code (repository root)

```text
src/
├── main.js              # Proceso principal: helper webPreferences, ciclo crop-ready, sin disableHardwareAcceleration, failsafe Escape
├── preload.js           # Puente contextBridge compatible con sandbox: true (lee versión de process.argv y expone notifyCropReady)
├── crop.html            # Overlay Alt+S: emite crop-ready al pintar #bg-canvas y maneja selección/anotación/Escape
├── toolbar.html         # Barra flotante: ajuste de tooltip en #btn-capture
├── editor.html          # Vista del editor completo (consume window.electronAPI.version)
├── editor.js            # Lógica vectorial del editor completo
└── picker.html          # Selector multimonitor
```

**Structure Decision**: Se mantiene la arquitectura monolítica ligera en `src/` propia del proyecto Electron actual, centralizando la configuración de `webPreferences` en una función reutilizable dentro de `src/main.js` para garantizar consistencia entre las cuatro ventanas.

## Implementation Phases (Resumen para `/speckit-tasks`)

1. **Fase 1 — Restaurar Preload Sandboxed (`src/preload.js` y `src/main.js`)**:
   - Crear helper `buildWebPreferences()` en `src/main.js` con `preload`, `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` y `additionalArguments: [`--app-version=${app.getVersion()}`]`, aplicándolo a `toolbarWindow`, `editorWindow`, `cropWindow` y `pickerWindow`.
   - En `src/preload.js`, eliminar `require('../package.json')`, extraer `version` desde `process.argv.find(a => a.startsWith('--app-version='))` y exponer `notifyCropReady: () => ipcRenderer.send('crop-ready')`.

2. **Fase 2 — Sincronizar Renderizado de `cropWindow` y Cierre Seguro (`src/main.js` y `src/crop.html`)**:
   - Eliminar `app.disableHardwareAcceleration()` en `src/main.js`.
   - Configurar `cropWindow` con `show: false`, `frame: false`, `transparent: false`, `backgroundColor: '#081f2b'`.
   - En `src/crop.html`, dentro de `img.onload` tras `bgCtx.drawImage(img, 0, 0)`, llamar `requestAnimationFrame(() => window.electronAPI.notifyCropReady())`.
   - En `src/main.js`, escuchar `ipcMain.once('crop-ready', ...)` (con timeout de respaldo de 350 ms) para hacer `cropWindow.show()` y `cropWindow.focus()` únicamente cuando el canvas ya está pintado.
   - Agregar failsafe en `cropWindow.webContents.on('before-input-event', ...)` para que `Alt+F4` o `Shift+Escape` (y `Escape` si el renderer fallara) siempre cierren `cropWindow`.

3. **Fase 3 — Pulido de UI y Verificación (`src/toolbar.html` + Validación)**:
   - Actualizar el tooltip de `#btn-capture` en `src/toolbar.html` a `Capturar recorte (Alt+S)`.
   - Ejecutar `node --check src/main.js` y `node --check src/preload.js`, probar con `pnpm start` y regenerar binarios si se requiere (`pnpm dist:win`).

## Complexity Tracking

Sin violaciones ni complejidad adicional que justificar.
