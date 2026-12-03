# Feature Specification: Corrección de Preload Sandboxed y Renderizado de Captura (`Alt + S`)

**Feature Branch**: `004-fix-preload-crop`  
**Created**: 2026-12-03  
**Status**: Planned  

## User Scenarios & Testing

### User Story 1 — Puente IPC Funcional bajo Sandbox de Electron 42 (Priority: P1)
Como usuario de ScreenShot en Windows, macOS o Linux, quiero que todas las ventanas (`toolbarWindow`, `cropWindow`, `editorWindow`, `pickerWindow`) dispongan de `window.electronAPI` sin fallar por restricciones de sandbox en Electron 42, manteniendo expuesta la versión de la aplicación (`version`) y la plataforma (`platform`).

**Acceptance Scenarios**:
1. **Given** la aplicación iniciada con `pnpm start` o ejecutable empaquetado, **When** se carga cualquier ventana con `preload.js` y `sandbox: true` (por defecto en Electron 42), **Then** `window.electronAPI` queda definido sin lanzar errores `module not found` y expone `version` igual a `package.json`.
2. **Given** la barra flotante visible, **When** el usuario hace clic en Capturar, Minimizar o Salir, **Then** las acciones IPC se ejecutan inmediatamente.

### User Story 2 — Selección y Cierre Confiables en Captura por Recorte (`Alt + S`) (Priority: P1)
Como usuario, quiero presionar `Alt + S`, ver la captura congelada sin pantallazos negros ni bloqueos, arrastrar el mouse para seleccionar el recorte (o pulsar `Escape` en cualquier instante para cancelar) y anotar sobre el área elegida.

**Acceptance Scenarios**:
1. **Given** cualquier escritorio activo en Windows/macOS/Linux, **When** el usuario presiona `Alt + S`, **Then** `cropWindow` solo se hace visible (`show()` + `focus()`) una vez que `#bg-canvas` terminó de dibujar la imagen capturada (`crop-ready`), o mediante un timeout de seguridad, evitando pantallas negras.
2. **Given** `cropWindow` abierta, **When** el usuario arrastra el cursor, **Then** se dibuja el recuadro `#selection` con dimensiones en tiempo real y al soltar aparece `#floating-toolbar`.
3. **Given** `cropWindow` abierta en cualquier estado (incluso si fallara la carga de imagen), **When** el usuario presiona `Escape`, **Then** la ventana de recorte se cierra inmediatamente sin bloquear el escritorio.

### User Story 3 — Composición Transparente Limpia en Windows (Priority: P2)
Como usuario de Windows, quiero que la barra flotante (`toolbarWindow`) conserve transparencia real sin artefactos y que el tooltip del botón de captura coincida con la acción ejecutada.

**Acceptance Scenarios**:
1. **Given** Windows con aceleración gráfica estándar habilitada, **When** inicia `toolbarWindow`, **Then** se renderiza con fondo transparente sin requerir `app.disableHardwareAcceleration()`.
2. **Given** el botón de captura en `toolbar.html`, **When** el usuario pasa el cursor encima, **Then** el tooltip indica claramente `Capturar recorte (Alt+S)` acorde a `startRegionCapture()`.

## Functional Requirements

- **FR-001**: `src/preload.js` MUST NOT usar `require()` hacia archivos locales fuera de los módulos permitidos por el sandbox de Electron (`electron`, `events`, `timers`, `url`).
- **FR-002**: `src/main.js` MUST inyectar la versión de la app (`--app-version=${app.getVersion()}`) mediante `webPreferences.additionalArguments` en las ventanas que cargan `preload.js`, y `preload.js` MUST extraerla de `process.argv`.
- **FR-003**: `src/crop.html` MUST registrar el listener de teclado `Escape` de forma resiliente (sin depender de que `onCropInit` tenga éxito previo) y MUST emitir un evento IPC `crop-ready` cuando `img.onload` haya dibujado `#bg-canvas`.
- **FR-004**: `src/main.js` MUST mostrar y enfocar `cropWindow` al recibir `crop-ready` (con un fallback de seguridad de 300 ms) y usar ventana opaca (`backgroundColor: '#081f2b'`) sin `transparent: true` en `cropWindow` para evitar problemas de click-through y DirectComposition a pantalla completa en Windows.
- **FR-005**: `src/main.js` MUST eliminar `app.disableHardwareAcceleration()` para preservar transparencia nativa en `toolbarWindow` y rendimiento 2D en canvas.
- **FR-006**: `src/toolbar.html` MUST alinear el atributo `title` de `#btn-capture` con la acción real (`Capturar recorte (Alt+S)`).

## Success Criteria

- **SC-001**: 0 errores de carga de `preload.js` en consola al abrir `toolbarWindow`, `cropWindow`, `editorWindow` y `pickerWindow` en Electron 42.
- **SC-002**: `Alt + S` permite arrastrar, seleccionar, anotar, copiar (`Ctrl+C`), guardar (`Ctrl+S`) y cancelar (`Escape`) en el 100% de los intentos sin pantalla negra ni bloqueo de escritorio.
