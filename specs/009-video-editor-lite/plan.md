# Implementation Plan: Editor de Video Lite

**Branch**: `009-video-editor-lite` | **Date**: 2026-12-04 | **Spec**: [spec.md](./spec.md)

## Summary

Implementar un editor de video ligero integrado en Klipex (`src/video-editor.html` / `src/video-editor.js`, accesible desde `video-preview.html` y el editor principal) con línea de tiempo (timeline) por pistas/capas, donde cada anotación (flecha, recuadro, texto, desenfoque) tiene `startTime` y `endTime` y se exporta nativamente con `<canvas>` + `MediaRecorder` a `.webm` sin FFmpeg.

## Technical Context

**Language/Version**: JavaScript (Node.js 22 / Electron 42)  
**Primary Dependencies**: HTML5 `<video>`, `<canvas>`, `canvas.captureStream()`, `MediaRecorder`  
**Storage**: Archivos `.webm` en `userData/video-cache/` y exportación final en `Videos/Klipex`  
**Testing**: Verificación manual en `pnpm start` y `node --check`  
**Constraints**: Cero dependencias binarias pesadas; `contextIsolation: true` vía `src/preload.js`

## Project Structure

```text
specs/009-video-editor-lite/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── contracts/
    └── ipc-video-editor.md
```

### Source Code Changes

```text
src/
├── video-editor.html    # UI del editor de video (reproductor, canvas overlay, timeline inferior)
├── video-editor.js      # Lógica de reproducción sincronizada, capas por tiempo y exportación
├── video-preview.html   # Botón "Editar en Timeline" para abrir video-editor.html
├── main.js              # Handler video:open-editor y guardado de video exportado
└── preload.js           # Canal openVideoEditor(cachePath)
```
