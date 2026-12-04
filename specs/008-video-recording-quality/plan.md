# Implementation Plan: Grabación de Video con Calidad Configurable

**Branch**: `008-video-recording-quality` | **Date**: 2026-12-04 | **Spec**: [spec.md](./spec.md)

## Summary

Agregar grabación de video nativa en Electron usando `desktopCapturer` + `MediaRecorder` (`.webm`) con **dos modos y atajos configurables**:
- **Grabar pantalla** (con selector de monitor, ej. `CommandOrControl+Shift+V`).
- **Grabar zona recortada** (selección de área en pantalla, ej. `Alt+V`).
Accesible desde la barra flotante (`src/toolbar.html`) y configurable desde la pestaña **Video** y **Atajos** en `src/settings.html` (resolución, FPS, bitrate, audio y atajos).

## Technical Context

**Language/Version**: JavaScript (Node.js 22 / Electron 42)  
**Primary Dependencies**: Electron (`desktopCapturer`, `ipcMain`, `BrowserWindow`), Chromium `MediaRecorder` API  
**Storage**: `app.getPath('userData')/settings.json` para preferencias de video; archivos `.webm` guardados en `app.getPath('videos')/Klipex`  
**Testing**: Verificación manual en `pnpm start` y `node --check`  
**Target Platform**: Windows, macOS, Linux (Electron)  
**Constraints**: Cero dependencias binarias pesadas (sin FFmpeg); mantener `contextIsolation: true` vía `src/preload.js`

## Project Structure

```text
specs/008-video-recording-quality/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── contracts/
    └── ipc-video-recording.md
```

### Source Code Changes

```text
src/
├── main.js          # Fuentes desktopCapturer, guardar .webm en Videos/Klipex, defaults de videoSettings
├── preload.js       # Canales video:getSources, video:saveRecording, video:toggle
├── toolbar.html     # Botón Grabar / Detener con indicador de estado y temporizador
├── recorder.html    # Ventana oculta/ligera que ejecuta navigator.mediaDevices + MediaRecorder
└── settings.html    # Pestaña "Video" (resolución, FPS, bitrate, audio)
```
