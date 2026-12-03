# Implementation Plan: Instalador de Escritorio, Segundo Plano, Splash Screen y Sitio de Descarga

**Branch**: `005-desktop-installer-splash` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-desktop-installer-splash/spec.md`

## Summary

Empaquetar **ScreenShot** como una aplicación de escritorio completa con instalador interactivo (`ScreenShot-Setup.exe` NSIS en Windows, `.dmg` en macOS y `.AppImage` en Linux) usando el logo oficial `assets/logo.png`, agregar una pantalla de carga inicial (`src/splash.html`) con el logo y nombre de la aplicación mientras carga el entorno, consolidar su ejecución en segundo plano en el System Tray (bloqueo de instancia única `requestSingleInstanceLock`, persistencia sin ventanas abiertas e inicio automático opcional con `--hidden`), y crear un sitio web estático de descarga (`docs/index.html` + GitHub Pages + `README.md`) conectado a las URLs permanentes de GitHub Releases.

## Technical Context

**Language/Version**: JavaScript (CommonJS en Electron Main/Preload, ES2022 + HTML5/CSS3 en Renderers y Landing Page), Node.js 18+  
**Primary Dependencies**: `electron` (`^42.11.18`), `electron-builder` (`^26.0.12`)  
**Storage**: N/A (preferencia `openAtLogin` gestionada nativamente por el SO a través de `app.setLoginItemSettings`)  
**Testing**: `node --check src/main.js src/preload.js src/editor.js`, compilación real de empaquetado local (`pnpm dist:win`) y validación interactiva definida en `quickstart.md`  
**Target Platform**: Windows 10/11 (`nsis` + `portable`), macOS (`dmg` + `zip`), Linux (`AppImage`) y Web estática (GitHub Pages)  
**Project Type**: `desktop-app` + sitio estático de distribución (`docs/`)  
**Performance Goals**: Renderizado inmediato de `splashWindow` (< 100 ms al abrir), transición suave a los ~1.4 s una vez cargada `toolbarWindow`, 0 conflictos de caché en ejecuciones repetidas  
**Constraints**: Mantener `sandbox: true` y `contextIsolation: true`; empaquetar `assets/logo.png` dentro de `app.asar`; no registrar `electron.exe` en el arranque del sistema durante desarrollo (`!app.isPackaged`)  
**Scale/Scope**: `package.json`, `src/main.js`, `src/splash.html`, `docs/index.html`, `docs/logo.png`, `.github/workflows/pages.yml`, `README.md`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Estado de `.specify/memory/constitution.md`**: Plantilla con placeholders sin restricciones normativas activas.
- **Evaluación Pre-Fase 0 y Post-Fase 1**: **PASS** (cero dependencias npm adicionales añadidas; se usan APIs nativas de Electron y configuración declarativa de `electron-builder`).

## Project Structure

### Documentation (this feature)

```text
specs/005-desktop-installer-splash/
├── spec.md                              # Especificación funcional (US1..US4, FR-001..FR-006)
├── plan.md                              # Este plan de implementación
├── research.md                          # Fase 0: Decisiones técnicas (NSIS, Tray, Splash, Pages)
├── data-model.md                        # Fase 1: Estados de arranque y manifiesto de artefactos
├── quickstart.md                        # Fase 1: Guía de prueba local e instalador
└── contracts/
    └── installer-and-lifecycle.md       # Fase 1: Contratos de electron-builder, Splash, Tray y Web
```

### Source Code (repository root)

```text
assets/
└── logo.png                             # Icono oficial 1024x1024 empaquetado en build.files e instaladores

src/
├── main.js                              # Single-instance lock, splashWindow -> toolbarWindow, Tray persistente + auto-inicio
├── preload.js                           # Puente IPC sandboxed (provee version a splash.html y editor.html)
├── splash.html                          # Nueva pantalla de carga con logo, nombre ScreenShot y animación
├── toolbar.html                         # Barra flotante minimalista
├── crop.html                            # Captura y anotación rápida (Alt+S)
├── editor.html                          # Editor completo (Ctrl+Shift+S)
├── editor.js                            # Lógica vectorial del editor
├── picker.html                          # Selector multimonitor
└── theme.css                            # Tipografía Plus Jakarta Sans y variables de color

docs/
├── index.html                           # Sitio web oficial de descarga directa (auto-detección de SO)
└── logo.png                             # Copia del logo oficial para servir en GitHub Pages

.github/workflows/
├── ci.yml                               # Verificación de sintaxis
├── release.yml                          # Publicación automática de instaladores al crear tags v*
└── pages.yml                            # Despliegue automático de docs/ en GitHub Pages
```

**Structure Decision**: Se conserva `src/` para el código Electron empaquetado en `app.asar`, se incorpora `"assets/**/*"` al empaquetado y se utiliza `docs/` en la raíz para el sitio web de descarga compatible de forma nativa con GitHub Pages sin afectar el tamaño del ejecutable instalado.

## Implementation Phases (Resumen para `/speckit-tasks`)

1. **Fase 1 — Pantalla de Carga (`src/splash.html` + orquestación en `src/main.js`)**:
   - Crear `src/splash.html` con diseño acorde a `theme.css`, mostrando `../assets/logo.png`, el título **ScreenShot**, versión `v1.0.0` y barra de progreso animada.
   - Crear `createSplashWindow()` en `src/main.js` y coordinar `createToolbarWindow({ show: false })` para mostrar la barra flotante y cerrar el splash tras `Promise.all([toolbarLoaded, delay(1400)])` (omitiendo splash y barra si se pasa `--hidden`).

2. **Fase 2 — Segundo Plano Real, Instancia Única e Inicio con el Sistema (`src/main.js`)**:
   - Implementar `app.requestSingleInstanceLock()` y handler `app.on('second-instance')` que restaura y enfoca `toolbarWindow`.
   - Usar `assets/logo.png` como icono de ventana y del `Tray` en Windows/Linux (manteniendo icono template en macOS).
   - Ajustar `window-all-closed` para mantener viva la app en segundo plano y añadir el checkbox `Iniciar con el sistema` (`app.setLoginItemSettings` con `--hidden`) en el menú contextual del `Tray`.

3. **Fase 3 — Instalador Todo-en-Uno con `electron-builder` (`package.json` y `release.yml`)**:
   - Incluir `"assets/**/*"` en `build.files`, configurar `"icon": "assets/logo.png"`, asistente `nsis` (`oneClick: false`, accesos directos, `ScreenShot-Setup.exe`) y nombres predecibles para `portable`, `mac` y `linux`.
   - Verificar que `.github/workflows/release.yml` capture todos los artefactos generados.

4. **Fase 4 — Sitio Web de Descarga y Documentación (`docs/`, `.github/workflows/pages.yml`, `README.md`)**:
   - Crear `docs/index.html` (y copiar `assets/logo.png` a `docs/logo.png`) con detección de SO y botones de descarga directa a `/releases/latest/download/...`.
   - Crear `.github/workflows/pages.yml` para publicar `docs/` automáticamente en GitHub Pages y actualizar `README.md` con enlaces directos al instalador y al sitio web.

## Complexity Tracking

Sin violaciones ni dependencias externas adicionales.
