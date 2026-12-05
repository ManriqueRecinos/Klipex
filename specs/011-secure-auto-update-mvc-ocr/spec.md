# Feature Specification: Actualización automática segura, arquitectura MVC y selector OCR

**Feature Branch**: `dev`
**Created**: 2026-12-04
**Status**: Implemented
**Input**: Al publicar una release, Klipex debe detectarla, descargarla e instalarla de forma automática y muy segura desde su propia ventana de actualización; el código debe reorganizarse con MVC/SOLID y rutas seguras para un proyecto open source; el OCR debe permitir seleccionar el texto concreto que se quiere copiar.

## User Scenarios & Testing

### User Story 1 - Actualización automática verificada (Priority: P1)
Como usuario de Windows con Klipex instalado, quiero que al pulsar **Buscar actualizaciones** (o al iniciar, si lo activé) Klipex encuentre la nueva release, me muestre las novedades y, al pulsar **Actualizar ahora**, la descargue, la verifique e instale sola, reabriéndose al terminar.

**Acceptance Scenarios**:
1. **Given** una release `vX.Y.Z` mayor que la instalada con `Klipex-Setup.exe`, `latest.json` y `latest.json.sig`, **When** pulso Actualizar ahora, **Then** veo descarga con progreso, verificación e instalación, y Klipex se reabre en la nueva versión con mis ajustes intactos.
2. **Given** un `latest.json` con firma inválida o de otra clave, **Then** la actualización automática se deshabilita y solo se ofrece la descarga manual.
3. **Given** un instalador cuyo tamaño o SHA-256 no coincide con el manifiesto firmado, **Then** el archivo se borra y se muestra un error; nunca se ejecuta.
4. **Given** una release con versión igual o menor (downgrade), **Then** no se ofrece actualización.
5. **Given** la versión portable, macOS o Linux, **Then** la ventana indica la descarga manual desde GitHub.

### User Story 2 - Selector de texto OCR (Priority: P1)
Como usuario, al pulsar **OCR** en la barra de recorte (`Alt+S`) o en el editor (`Ctrl+Shift+S`) quiero ver resaltadas las palabras detectadas sobre la imagen y elegir cuáles copiar.

**Acceptance Scenarios**:
1. **Given** una imagen con texto, **When** pulso OCR, **Then** aparece una caja por palabra y nada se copia todavía.
2. **When** arrastro un área, hago clic (Ctrl/Shift+clic para añadir) o doble clic (línea completa), **Then** solo esas palabras quedan seleccionadas y **Copiar selección** / `Ctrl+C` copia ese texto respetando líneas.
3. `Esc` cierra el selector sin cerrar el recorte ni el editor.

### User Story 3 - Código mantenible y seguro (Priority: P2)
Como colaborador open source, quiero un proceso principal organizado en modelos, servicios, vistas, IPC y controladores con dependencias inyectadas, vistas sin scripts inline y rutas confinadas, para poder contribuir sin romper la seguridad.

**Acceptance Scenarios**:
1. Ningún IPC acepta rutas de archivo: los videos se identifican con ids opacos resueltos dentro de `userData/video-cache`.
2. Toda vista tiene CSP sin `'unsafe-inline'` en scripts.
3. `pnpm test` cubre modelos, rutas, IPC, OCR, vistas y la cadena de confianza del actualizador.

## Requirements

- **FR-001**: El cliente solo consulta `api.github.com/repos/ManriqueRecinos/Klipex/releases/latest` y descarga de `github.com/ManriqueRecinos/Klipex/releases/download/` (redirecciones solo a CDN oficiales de GitHub, HTTPS sin credenciales).
- **FR-002**: `latest.json` (esquema 1: `version`, `minimumVersion`, `releaseDate`, `notesUrl`, `signed`, `installer{name,size,sha256}`) se verifica con Ed25519 contra la clave pública embebida; sin clave, falla cerrado.
- **FR-003**: La versión del manifiesto debe coincidir con el tag y ser mayor que la instalada.
- **FR-004**: La descarga aborta al superar el tamaño firmado; tamaño y SHA-256 se comparan con el manifiesto y se re-calcula el hash justo antes de ejecutar (TOCTOU). Si `signed: true`, se exige Authenticode `Valid`.
- **FR-005**: El instalador se lanza con `/SILENT /SUPPRESSMSGBOXES /NORESTART /CLOSEAPPLICATIONS /LANG=… /RELAUNCH=1`.
- **FR-006**: La clave privada nunca está en el repositorio; CI la lee del secreto `UPDATE_SIGNING_KEY` en el entorno `release`.
- **FR-007**: El OCR devuelve palabras con coordenadas; no escribe en el portapapeles hasta que el usuario elige.
- **FR-008**: Ajustes de app y de actualización comparten un único modelo (`SettingsStore`) para no pisarse.

## Success Criteria
- **SC-001**: v1.0.0 → v1.0.1 se actualiza sin intervención más allá de pulsar "Actualizar ahora".
- **SC-002**: 0 rutas de archivo aceptadas desde renderers; 0 scripts inline.
- **SC-003**: Suite `node --test` en verde.
