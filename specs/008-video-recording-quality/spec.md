# Feature Specification: Grabación de Video con Calidad Configurable

**Feature Branch**: `008-video-recording-quality`  
**Created**: 2026-12-04  
**Status**: Draft  
**Input**: Opción para grabar video de pantalla/región desde la barra flotante con configuración de calidad (resolución, FPS, bitrate y audio).

## User Scenarios & Testing

### User Story 1 - Grabar video desde la barra flotante o atajos (Priority: P1)
Como usuario, quiero poder grabar video en **dos modos** (desde la barra flotante o con atajos de teclado configurables):
- **Grabar pantalla** (permitiendo elegir el monitor si hay varios, ej. `Ctrl+Shift+V`).
- **Grabar zona recortada** (seleccionando el área de la pantalla igual que en captura, ej. `Alt+V`).

**Acceptance Scenarios**:
1. **Given** la barra flotante visible, **When** hago clic en **Grabar video**, **Then** inicia la grabación y se muestra un indicador/botón de **Detener** con temporizador.
2. **Given** una grabación activa, **When** hago clic en **Detener**, **Then** el archivo `.webm` se guarda automáticamente y se notifica al usuario.

### User Story 2 - Configurar calidad de grabación (Priority: P1)
Como usuario, quiero configurar en **Configuraciones** la resolución (`720p`, `1080p`, `native`), FPS (`15`, `30`, `60`), bitrate (`low`, `medium`, `high`) y fuente de audio (`none`, `mic`, `system`).

**Acceptance Scenarios**:
1. **Given** la pestaña **Video** en `settings.html`, **When** selecciono `1080p`, `30 fps`, `medium` y guardo, **Then** la siguiente grabación usa esos parámetros en `MediaRecorder`.
