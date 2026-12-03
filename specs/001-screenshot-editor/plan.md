# Implementation Plan: ScreenShot (Electron estilo ScreenRec)

**Branch**: `001-screenshot-editor` | **Date**: 2026-12-03 | **Spec**: [spec.md](file:///home/antigravity/ManriqueRecinos/ScreenShot/specs/001-screenshot-editor/spec.md)

## Summary
Aplicación de escritorio multiplataforma construida con **Electron** que replica la experiencia minimalista de **ScreenRec** para capturas de pantalla: una barra flotante siempre visible, captura instantánea vía `desktopCapturer` y un editor de anotaciones basado en HTML5 `<canvas>` con exportación al portapapeles y archivo `.png`.

## Technical Context
- **Runtime / Framework**: Electron `^35.0.0` (Node.js 22 + Chromium)
- **Frontend**: HTML5, CSS3 (glassmorphism oscuro), Vanilla JavaScript + HTML5 Canvas 2D
- **IPC & Seguridad**: `contextIsolation: true`, `nodeIntegration: false`, puente seguro en `src/preload.js`
- **Plataformas objetivo**: Linux, Windows, macOS

## Project Structure

```text
ScreenShot/
├── package.json
├── .gitignore
├── specs/
│   └── 001-screenshot-editor/
│       ├── spec.md
│       └── plan.md
└── src/
    ├── main.js          # Proceso principal: barra flotante, atajo global, desktopCapturer, IPC
    ├── preload.js       # ContextBridge seguro entre main y renderers
    ├── toolbar.html     # UI de la barra flotante estilo ScreenRec
    ├── toolbar.css      # Estilos glassmorphic de la barra flotante
    ├── editor.html      # UI del editor de capturas y anotaciones
    ├── editor.css       # Estilos del editor (barra superior de herramientas + lienzo)
    └── editor.js        # Lógica de Canvas 2D (flechas, rectángulos, texto, lápiz, undo, export)
```

## Implementation Phases

### Fase 1: Base del Proyecto y Barra Flotante *(Completada)*
- Configurar `package.json` con Electron y `.gitignore`.
- Implementar `src/main.js` con ventana flotante (`alwaysOnTop`, `transparent`, `frame: false`), atajo global `CommandOrControl+Shift+S` y captura con `desktopCapturer`.
- Implementar `src/preload.js`, `src/toolbar.html` y `src/toolbar.css`.

### Fase 2: Editor de Anotaciones (`src/editor.html`, `src/editor.css`, `src/editor.js`)
- Crear la interfaz del editor con barra de herramientas superior:
  - Herramientas: **Flecha**, **Rectángulo**, **Texto**, **Lápiz**, **Resaltador**.
  - Controles: **Paleta de colores**, **Grosor de trazo**, **Deshacer (`Ctrl+Z`)**, **Limpiar**.
  - Acciones: **Copiar al portapapeles**, **Guardar PNG**, **Cerrar (`Esc`)**.
- Implementar el motor de dibujo en `<canvas>` con historial de estados (stack de `ImageData` o lista de objetos vectoriales) para soportar `Undo` limpio sin perder la imagen base.

### Fase 3: Instalación de Dependencias y Verificación
- Ejecutar `npm install` para instalar Electron.
- Verificar la sintaxis y estructura de todos los archivos (`node --check src/main.js src/preload.js src/editor.js`).
- Probar el arranque de la aplicación.
