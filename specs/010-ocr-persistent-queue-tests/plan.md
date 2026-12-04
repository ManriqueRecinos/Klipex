# Implementation Plan: OCR, Cola Persistente y Tests Automatizados

**Branch**: `010-ocr-persistent-queue-tests` | **Date**: 2026-12-04 | **Spec**: [spec.md](./spec.md)

## Summary

1. **OCR local en pantalla**: integrar reconocimiento de texto en `src/main.js` (usando PowerShell `Windows.Media.Ocr` nativo en Windows 10/11 sin dependencias externas pesadas, con fallback claro en otros SO) accesible desde `crop.html` y `editor.html`.
2. **Cola persistente**: guardar los ítems de `captureQueue` en `userData/queue-cache/queue.json` + archivos `.png` individuales para restaurarlos al iniciar la app.
3. **Tests automatizados**: agregar `tests/` usando el runner nativo `node --test` (`pnpm test`) para validar settings, cola persistente y sintaxis.
4. **Fuente global `Arial` y scrollbars personalizados**: actualizar `--font-sans` a `Arial, Helvetica, sans-serif` y agregar estilos `::-webkit-scrollbar` en `src/theme.css` para todas las vistas y modales.
5. **Mejoras en Editor (`editor.html`/`editor.js` y `crop.html`)**:
   - Desplazamiento horizontal en la barra de herramientas con `Shift + Scroll` cuando la ventana es estrecha.
   - Nueva herramienta **Línea** (`line`).
   - Soporte de **saltos de línea con `Ctrl + Enter`** en la herramienta de Texto (renderizado multilínea en `<canvas>`).

## Technical Context

**Language/Version**: JavaScript (Node.js 22 / Electron 42)  
**Primary Dependencies**: Node `node:test`, `node:assert`, PowerShell `Windows.Media.Ocr` (nativo en Windows, 0 MB extra)  
**Storage**: `userData/queue-cache/` (`queue.json` + `.png`)  
**Testing**: `pnpm test` (`node --test tests/*.test.js`)

## Project Structure

```text
specs/010-ocr-persistent-queue-tests/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── contracts/
    └── ipc-ocr-and-queue.md
```

### Source Code Changes

```text
src/
├── main.js          # OCR vía Windows.Media.Ocr, persistencia de queue-cache/ y IPC ocr:extract
├── preload.js       # Exponer extractTextOcr(dataUrl)
├── crop.html        # Botón "Copiar texto (OCR)" en barra de recorte
└── editor.html      # Botón "OCR" en editor principal
tests/
└── core.test.js     # Tests unitarios de settings, cola y contratos
```
