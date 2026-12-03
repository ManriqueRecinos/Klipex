# Implementation Plan: ScreenShot (Electron estilo ScreenRec)

**Branch**: `001-screenshot-editor` | **Date**: 2026-12-03 | **Spec**: [spec.md](file:///home/antigravity/ManriqueRecinos/ScreenShot/specs/001-screenshot-editor/spec.md)

## Technical Context
- **Runtime / Framework**: Electron `^35.0.0` + `electron-builder` `^26.0.12`
- **Package Manager**: `pnpm`
- **Frontend**: HTML5, CSS3, Vanilla JS + Motor Vectorial Canvas 2D
- **IPC & Seguridad**: `contextIsolation: true`, `nodeIntegration: false`, `contextBridge` en `src/preload.js`

## Project Structure

```text
ScreenShot/
├── LICENSE, SECURITY.md, CONTRIBUTING.md
├── .github/workflows/ci.yml & PULL_REQUEST_TEMPLATE.md
├── package.json & pnpm-lock.yaml
└── src/
    ├── main.js       # Barra flotante, Alt+S, Ctrl+Shift+S/A, IPC
    ├── preload.js    # ContextBridge seguro
    ├── toolbar.html  # UI barra flotante
    ├── toolbar.css   # Estilos limpios sin artefactos
    ├── crop.html     # Selector de área Alt+S + barra flotante inline + clip estricto
    ├── picker.html   # Selector multi-monitor
    ├── editor.html   # UI del editor completo
    ├── editor.css    # Estilos oscuros del editor
    └── editor.js     # Motor vectorial (Seleccionar, Flecha, Recuadro, Lápiz, Resaltar, Texto, 1,2,3, Opacar, Undo/Redo)
```
