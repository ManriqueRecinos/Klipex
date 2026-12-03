# Feature Specification: ScreenShot — Aplicación de Captura y Anotación estilo ScreenRec

**Feature Branch**: `001-screenshot-editor`  
**Created**: 2026-12-03  
**Updated**: 2026-12-03  
**Status**: Implemented  

## User Scenarios & Testing

### User Story 1 — Barra Flotante Minimalista y Modos de Captura (Priority: P1)
- **Barra flotante**: Ventana `alwaysOnTop`, transparente y sin bordes ni artefactos rectangulares en Windows.
- **`Alt + S` (Captura por recorte inline)**: Permite seleccionar un área en pantalla y muestra una barra flotante de anotación directamente junto al recorte (sin abrir ventana aparte), restringiendo todas las anotaciones estrictamente dentro del cuadro seleccionado.
- **`Ctrl + Shift + S` / `Ctrl + Shift + A` (Pantalla completa)**: Captura toda la pantalla; si hay múltiples monitores, abre un selector visual de pantalla.

### User Story 2 — Editor Vectorial de Anotaciones (Priority: P1)
- Herramientas: **Seleccionar (`V`)**, **Flecha**, **Recuadro**, **Lápiz libre**, **Resaltador**, **Texto**, **Numeración (`1,2,3`)** y **Opacar / Máscara (pixelado)**.
- Edición vectorial: Seleccionar cualquier elemento agregado para **moverlo**, **redimensionarlo**, **cambiar su color/grosor** o **eliminarlo** (`Delete` / `Backspace`).
- Historial completo: **Deshacer (`Ctrl + Z`)** y **Rehacer (`Ctrl + Y`)**.

### User Story 3 — Exportación Instantánea y Ejecutable (Priority: P1)
- Las capturas se mantienen solo en memoria hasta que el usuario pulsa **Copiar (`Ctrl + C`)** o **Guardar PNG (`Ctrl + S`)**.
- Empaquetado como ejecutable portable e instalador para Windows (`.exe`), Linux (`AppImage`) y macOS (`dmg`) mediante `electron-builder`.
