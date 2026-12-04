# Feature Specification: Editor de Video Lite (Timeline + Anotaciones por Tiempo)

**Feature Branch**: `009-video-editor-lite`  
**Created**: 2026-12-04  
**Status**: Draft  
**Input**: Editor de video ligero en la vista general para agregar elementos (flechas, recuadros, textos, desenfoque) en un momento específico del video (`startTime` → `endTime`) y exportar el video editado.

## User Scenarios & Testing

### User Story 1 - Agregar elementos con tiempo en la línea de tiempo (Priority: P1)
Como usuario, quiero abrir un video grabado en el editor, posicionarme en un segundo de la línea de tiempo y agregar una anotación (texto, flecha, recuadro o desenfoque) con duración configurable (`inicio` y `fin`) para que aparezca y desaparezca automáticamente.

**Acceptance Scenarios**:
1. **Given** un video cargado en el editor, **When** agrego un elemento en el segundo `00:03` con fin `00:07`, **Then** aparece en el `<canvas>` solo entre `00:03` y `00:07`.
2. **Given** la línea de tiempo inferior, **When** arrastro o ajusto los extremos de una capa, **Then** se actualiza su `startTime` y `endTime`.

### User Story 2 - Exportar video editado (Priority: P1)
Como usuario, quiero exportar el video con las anotaciones aplicadas a un archivo `.webm` sin dependencias externas pesadas.

**Acceptance Scenarios**:
1. **Given** un video con capas en el timeline, **When** hago clic en **Exportar video**, **Then** se renderiza el `<video>` + `<canvas>` con `MediaRecorder` y se guarda el `.webm` final.
