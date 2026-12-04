# Implementation Plan: Configuraciones en Barra Flotante y Carrusel de Cola de Capturas

**Branch**: `007-settings-and-queue-carousel` | **Date**: 2026-12-04 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/007-settings-and-queue-carousel/spec.md`

## Summary

Agregar dos nuevas capacidades accesibles desde la barra flotante (`src/toolbar.html`):
1. **Panel de Configuraciones** (icono de tuerca/engranaje): permite configurar atajos globales de captura, idioma de la interfaz (`es`/`en`) y opciones visibles durante la captura (ej. mostrar lupa, mostrar dimensiones, ocultar barra flotante al capturar), persistidas en `app.getPath('userData')/settings.json`.
2. **Carrusel de Cola de Capturas** (icono de cola/galería): abre una ventana/panel flotante con las capturas en cola en orden, navegable como carrusel; al hacer hover sobre una imagen muestra botones de **Editar** y **Eliminar**, y al hacer clic en una imagen (o en Editar) la carga en el editor (`src/editor.html`).
3. **Release `v1.0.2` con nuevo estilo**: actualizar la versión a `1.0.2` (`package.json`, `RELEASE_NOTES.md`) y renovar los estilos/formato de presentación de la release en `.github/workflows/release.yml` (y `docs/index.html` si aplica).
4. **Optimizaciones de rendimiento y fluidez**: acelerar el flujo de captura (`desktopCapturer` / `crop.html`), reducir copias pesadas de imágenes en memoria/IPC y optimizar animaciones y renderizado en `toolbar.html`, `queue.html` y `editor.js` (`requestAnimationFrame`, aceleración por GPU).
5. **Menú flotante compacto (~45% más pequeño)**: ajustar dimensiones de la ventana flotante en `src/main.js` y reducir paddings, iconos y tipografía en `src/toolbar.html` / `src/toolbar.css` para que ocupe ~45% menos espacio en pantalla.

## Technical Context

**Language/Version**: JavaScript (Node.js 22 / Electron 42)  
**Primary Dependencies**: Electron (`BrowserWindow`, `ipcMain`, `ipcRenderer`, `globalShortcut`, `app`), HTML/CSS/JS vanilla  
**Storage**: JSON local en `app.getPath('userData')/settings.json` y cola de capturas en memoria en `main.js` (con referencias a archivos temporales/dataURLs)  
**Testing**: Verificación manual en Electron (`pnpm start`) + checks de sintaxis/build (`pnpm pack:win`)  
**Target Platform**: Windows, macOS, Linux (Electron desktop)  
**Project Type**: Desktop app (Electron multi-window)  
**Performance Goals**: Apertura instantánea (<150 ms) de Configuraciones y Carrusel; cambio de atajo global sin reiniciar la app  
**Constraints**: Mantener `contextIsolation: true` y `nodeIntegration: false` vía `src/preload.js`  
**Scale/Scope**: 2 nuevas vistas (`settings.html` + `queue.html` o modales/ventanas dedicadas), extensión de `toolbar.html`, `main.js`, `preload.js` y `crop.html`

## Constitution Check

*GATE: Passed.* La constitución del proyecto está en plantilla base; se mantienen los estándares de seguridad de Electron (`preload.js` con `contextBridge`, sin `nodeIntegration`).

## Project Structure

### Documentation (this feature)

```text
specs/007-settings-and-queue-carousel/
├── plan.md              # Este archivo
├── research.md          # Decisiones técnicas (Phase 0)
├── data-model.md        # Modelo de Settings y QueueItem (Phase 1)
├── quickstart.md        # Guía de prueba manual (Phase 1)
└── contracts/
    └── ipc-settings-and-queue.md  # Contratos IPC (Phase 1)
```

### Source Code (repository root)

```text
src/
├── main.js              # Gestión de settings.json, globalShortcut, cola de capturas y ventanas
├── preload.js           # Exposición segura de IPC para settings, i18n y queue
├── toolbar.html         # Icono de tuerca (Configuraciones) e icono de Cola/Carrusel
├── toolbar.css          # Estilos de nuevos botones y badge de cantidad en cola
├── settings.html        # Nueva ventana de Configuraciones (atajos, idioma, opciones de captura)
├── queue.html           # Nueva ventana de Carrusel de imágenes en cola (hover Editar/Eliminar)
├── i18n.js              # Diccionario ligero ES/EN compartido entre vistas
└── crop.html            # Aplicar opciones de visualización configuradas al capturar
```

## Complexity Tracking

No hay desviaciones arquitectónicas; se reutiliza el patrón existente de ventanas ligeras en Electron (`toolbar.html`, `picker.html`, `editor.html`).
