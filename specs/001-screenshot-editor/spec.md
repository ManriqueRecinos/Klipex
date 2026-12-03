# Feature Specification: ScreenShot — Aplicación de Captura y Anotación estilo ScreenRec

**Feature Branch**: `001-screenshot-editor`  
**Created**: 2026-12-03  
**Status**: Draft  
**Input**: Aplicación de escritorio con Electron estilo ScreenRec enfocada en captura de pantalla (Screenshot) con herramientas de anotación (flechas, texto, recuadros, dibujo libre) y barra flotante minimalista.

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Barra Flotante Minimalista y Captura Rápida (Priority: P1)
Como usuario, quiero tener una barra de herramientas flotante discreta (siempre visible en el borde de la pantalla) y un atajo de teclado global (`Ctrl+Shift+S` / `Cmd+Shift+S`) para capturar la pantalla al instante sin interrumpir mi flujo de trabajo.

**Why this priority**: Es el punto de entrada principal de la experiencia ScreenRec.

**Independent Test**:
- Al iniciar la aplicación, aparece la barra flotante sin bordes (`frameless`) en el borde derecho de la pantalla.
- Al hacer clic en el botón de cámara o presionar `Ctrl+Shift+S`, la barra se oculta brevemente, se captura la pantalla principal y se abre el editor con la imagen capturada.

### User Story 2 — Editor de Anotaciones sobre Captura (Priority: P1)
Como usuario, quiero poder dibujar anotaciones claras sobre la captura (flechas, rectángulos, texto, lápiz libre y resaltador) con selector de color y grosor, además de poder deshacer cambios.

**Why this priority**: Es la funcionalidad central solicitada por el usuario.

**Independent Test**:
- El editor muestra la captura en un `<canvas>` de alta resolución.
- Cada herramienta (Flecha, Rectángulo, Texto, Lápiz, Resaltador) dibuja correctamente sobre la imagen.
- El botón Deshacer (`Ctrl+Z`) revierte la última anotación sin borrar la captura base.

### User Story 3 — Exportación Instantánea (Portapapeles y PNG) (Priority: P1)
Como usuario, quiero copiar la captura anotada directamente al portapapeles o guardarla como archivo `.png` en mi equipo con un solo clic.

**Why this priority**: Permite compartir o archivar la captura inmediatamente después de editarla.

**Independent Test**:
- Al pulsar **Copiar**, la imagen final (captura + anotaciones) queda en el portapapeles del sistema.
- Al pulsar **Guardar PNG**, se abre el diálogo nativo para guardar el archivo `.png` en disco.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: La aplicación debe ejecutarse en Electron (multiplataforma: Linux, Windows, macOS).
- **FR-002**: Debe mostrar una barra flotante `alwaysOnTop`, `transparent`, `frame: false` y arrastrable.
- **FR-003**: Debe soportar captura de pantalla mediante `desktopCapturer` y atajo global `CommandOrControl+Shift+S`.
- **FR-004**: El editor debe incluir herramientas de: Flecha, Rectángulo, Texto, Lápiz libre y Resaltador.
- **FR-005**: El editor debe incluir paleta de colores, selector de grosor y función Deshacer (`Undo`) / Limpiar.
- **FR-006**: Debe permitir copiar la imagen compuesta al portapapeles (`clipboard.writeImage`) y guardarla como `.png` (`dialog.showSaveDialog`).
