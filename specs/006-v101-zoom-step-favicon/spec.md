# Feature Specification: Klipex v1.0.1 — Numeración Inteligente, Lupa/Zoom de Precisión y Favicon Web

**Feature Branch**: `006-v101-zoom-step-favicon`  
**Created**: 2026-12-03  
**Target Version**: `1.0.1`  
**Status**: Planned  

## User Scenarios & Testing

### User Story 1 — Numeración Inteligente con Reutilización de Huecos (`1, 2, 3...`) (Priority: P1)
Como usuario que anota pasos numerados tanto en `Alt + S` (`src/crop.html`) como en `Ctrl + Shift + S` (`src/editor.js`), quiero que al eliminar cualquier número, el contador reutilice automáticamente el menor número disponible en lugar de seguir incrementando indefinidamente.

**Acceptance Scenarios**:
1. **Given** anotaciones numeradas `1, 2, 3, 4, 5` en el lienzo, **When** el usuario elimina el `5` (`Delete`/`Backspace`), **Then** el siguiente paso que agregue será `5`.
2. **Given** anotaciones numeradas `1, 2, 3, 4, 5`, **When** el usuario elimina el `3`, **Then** el siguiente paso que agregue será `3` y el subsiguiente volverá a ser `6` (el menor entero positivo `>= 1` libre).
3. **Given** un `Deshacer` (`Ctrl+Z`) o `Rehacer` (`Ctrl+Y`) o `Limpiar todo`, **When** cambia la lista de anotaciones, **Then** el próximo número siempre se calcula dinámicamente desde `annotations` actuales sin desincronizarse.

### User Story 2 — Lupa / Zoom de Precisión en Captura por Recorte (`Alt + S`) (Priority: P1)
Como usuario que recorta un área con `Alt + S`, quiero tener una herramienta/botón de **Lupa** en la barra flotante (`#floating-toolbar`) para acercar la imagen dentro del recorte y poder anotar con mucha mayor precisión.

**Acceptance Scenarios**:
1. **Given** un recorte activo en fase de anotación (`Alt + S`), **When** el usuario hace clic en el botón de **Lupa** (o usa `Ctrl + scroll` dentro del recorte), **Then** la vista del recorte se amplía por niveles (`1x` → `1.5x` → `2x` → `3x` → `1x`) manteniendo las coordenadas del puntero mapeadas exactamente al lienzo (`toCanvas`) para dibujar flechas, textos, recuadros o pasos sin desfase.
2. **Given** un recorte ampliado con Lupa en `crop.html`, **When** el usuario pulsa **Copiar (`Ctrl+C`)** o **Guardar (`Ctrl+S`)**, **Then** la imagen exportada conserva siempre la resolución original `1:1` del recorte sin recortarse ni deformarse por el zoom visual.

### User Story 3 — Zoom Anclado al Cursor y Paneo Horizontal en Editor (`Ctrl + Shift + S`) (Priority: P1)
Como usuario del editor completo (`Ctrl + Shift + S`), quiero acercar o alejar la captura con **`Ctrl + scroll`** exactamente hacia el punto donde está mi cursor, y desplazarme lateralmente con **`Shift + scroll`** de forma fluida.

**Acceptance Scenarios**:
1. **Given** una captura abierta en `editor.html`, **When** el usuario gira la rueda del mouse manteniendo presionado **`Ctrl`** (`e.ctrlKey`), **Then** el zoom (`0.25x` a `5.0x`) se aplica anclado al píxel exacto bajo el cursor (`scrollLeft` y `scrollTop` ajustados tras escalar) para que el punto señalado no se mueva de lugar.
2. **Given** una captura ampliada que desborda el ancho visible de `.canvas-stage`, **When** el usuario gira la rueda del mouse manteniendo presionado **`Shift`** (`e.shiftKey`), **Then** el contenedor se desplaza horizontalmente a izquierda o derecha de manera fluida sin importar la posición del cursor.

### User Story 4 — Favicon Nítido en la Pestaña Web y Release `v1.0.1` (Priority: P2)
Como visitante de la web oficial (`docs/index.html`), quiero ver el ícono de **Klipex** grande y nítido en la pestaña del navegador (sin el margen transparente que lo hacía ver diminuto) y que la aplicación se publique como versión `1.0.1`.

**Acceptance Scenarios**:
1. **Given** `docs/index.html` abierta en Chrome/Edge/Firefox, **When** se carga la pestaña, **Then** `<link rel="icon">` apunta a `./favicon.png` (`64×64` recortado al borde del icono azul), viéndose grande y nítido.

### User Story 5 — Cola de Capturas en Memoria para Edición por Lotes (Priority: P1)
Como usuario que toma varias capturas seguidas antes de enviarlas, quiero poder enviar capturas a una **cola en memoria** (sin guardarlas en disco) e ir abriéndolas una por una en el Editor para anotarlas, copiarlas (`Ctrl+C`) y pasar a la siguiente.

**Acceptance Scenarios**:
1. **Given** un recorte hecho con `Alt + S` (`crop.html`) o una captura completa (`Ctrl + Shift + S`), **When** el usuario pulsa **`+ Cola`** (en `crop.html`) o toma una nueva captura mientras el editor tiene capturas en cola, **Then** la captura se añade a la cola en memoria en `main.js` con sus anotaciones independientes y se muestra el contador en la cola.
2. **Given** múltiples capturas en la cola dentro del Editor (`editor.html`), **When** el usuario hace clic en una miniatura de la cola o pulsa **Siguiente**, **Then** carga esa captura con su estado vectorial propio, y al copiarla (`Ctrl+C`) puede avanzar a la siguiente o quitarla de la cola (`×`) sin tocar el disco.

## Functional Requirements

- **FR-001**: Reemplazar el contador incremental `stepCounter++` en `src/crop.html` y `src/editor.js` por `getNextStepNumber(annotations)` que retorna el menor entero `n >= 1` ausente en `annotations.filter(s => s.type === 'step')`.
- **FR-002**: Agregar botón de **Lupa** (`#btn-zoom`) en `#floating-toolbar` de `src/crop.html` con soporte de niveles de zoom (`1x`, `1.5x`, `2x`, `3x`), indicador visual del nivel activo, paneo con `Shift+scroll` / `Space+arrastre` o scroll natural, y mapeo exacto de coordenadas en `toCanvas(cx, cy)`.
- **FR-003**: Implementar en `src/editor.js` y `src/editor.css` zoom continuo (`0.25x`–`5.0x`) con `Ctrl + wheel` anclado al cursor (`getBoundingClientRect()` + ajuste inmediato de `stage.scrollLeft` y `stage.scrollTop`), paneo horizontal con `Shift + wheel`, y actualización exacta de `getCanvasCoords(e)` y `#text-input`.
- **FR-004**: Generar `docs/favicon.png` (`64×64` recortado sin margen transparente excesivo) desde `assets/logo.png` y enlazarlo en `docs/index.html`.
- **FR-005**: Actualizar la versión del proyecto a `1.0.1` en `package.json`, `README.md`, `RELEASE_NOTES.md` y `docs/index.html`.
