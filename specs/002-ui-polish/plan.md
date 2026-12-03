# Implementation Plan: Mejoras de UI e Iconografía Local

**Branch**: `002-ui-polish` | **Date**: 2026-12-03 | **Spec**: [spec.md](file:///home/antigravity/ManriqueRecinos/ScreenShot/specs/002-ui-polish/spec.md)

## Technical Context
- **Iconos Locales**: Descargar `lucide.min.js` en `src/vendor/lucide.min.js` (cero dependencias de CDN, 100% offline).
- **Ventana Editor (`Ctrl + Shift + S`)**: Agregar controles IPC en `src/main.js` y `src/preload.js` (`window-minimize`, `window-maximize`, `window-close`) y barra de título + menú en `src/editor.html` / `src/editor.css` / `src/editor.js`.
- **Barra Flotante (`Alt + S`)**: Reemplazar caracteres Unicode por iconos Lucide locales y pulir espaciado, sombras y visibilidad del grip de arrastre en `src/crop.html`.
