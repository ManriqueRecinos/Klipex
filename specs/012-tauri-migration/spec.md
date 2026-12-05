# Feature Specification: Migración de Electron a Tauri 2

**Feature Branch**: `dev` (desarrollada en `feat/tauri-migration` y fusionada)
**Created**: 2026-12-05
**Status**: Implemented
**Input**: Sustituir Electron por Tauri 2 en toda la aplicación, sin perder funciones: capturas, editor, cola, OCR, grabación de video con audio del sistema, editor de video, ajustes, bandeja, atajos, reporte de errores y actualización automática firmada (ahora con parches delta). Publicar instaladores ligeros para Windows, macOS y Linux desde la rama `dev`.

## Contexto

Klipex 1.0 se distribuía con Electron: instalador de ~95 MB (Chromium + Node incluidos), arranque lento y mucha superficie de ataque. Tauri usa el WebView del sistema (WebView2 en Windows, WKWebView en macOS, WebKitGTK en Linux) y un proceso principal en Rust: instalador de ~3,5 MB y ejecutable de ~8 MB.

Las vistas (HTML/JS/CSS de `src/`) se conservan sin cambios de interfaz: un puente (`src-tauri/bridge.js`) expone la misma API `window.electronAPI` que antes daba el preload de Electron.

## User Scenarios & Testing

### User Story 1 - Misma app, mucho más ligera (Priority: P1)
Como usuario de Windows, quiero descargar un instalador de pocos MB que instale Klipex sin permisos de administrador y con su icono, y que todo funcione como antes.

**Acceptance Scenarios**:
1. **Given** `Klipex-Setup.exe` (≈3,5 MB), **When** lo descargo, **Then** el navegador, la barra de descargas y el Explorador muestran el icono de Klipex.
2. **When** lo instalo, **Then** queda en `%LOCALAPPDATA%\Klipex`, aparece en "Aplicaciones instaladas" con versión e icono, y se abre la pantalla de inicio y la barra flotante.
3. **Given** la app abierta, **When** uso `Alt+S`, `Ctrl+Shift+S`, el editor, la cola, el OCR y los ajustes, **Then** funcionan igual que en Electron y el logo se ve en Ajustes, inicio y actualización.

### User Story 2 - Grabación de video nativa (Priority: P1)
Como usuario, quiero grabar la pantalla completa o una zona, con audio del sistema, y editar el video.

**Acceptance Scenarios**:
1. **When** pulso Grabar pantalla/zona, **Then** aparece el indicador; con F9 (o su botón) empieza tras la cuenta atrás, F10 pausa, F11 detiene y Esc cancela.
2. **Then** el resultado es un MP4 H.264 (con pista AAC si el audio del sistema está activo) que se previsualiza y se abre en el editor de video.
3. La barra flotante queda pegada al borde derecho del monitor principal, sea cual sea su escala o tamaño (ultrawide + portátil).

### User Story 3 - Actualización con solo los cambios (Priority: P1)
Como usuario con Klipex instalado o portable, quiero que **Buscar actualizaciones** (bandeja o ajustes) encuentre la nueva versión y que **Instalar versión** descargue solo los cambios, se verifique y reabra Klipex.

**Acceptance Scenarios**:
1. **Given** una release más nueva, **Then** la ventana muestra **Omitir esta versión**, **Ver versión en GitHub** e **Instalar versión**.
2. **Given** que mi exe es exactamente la versión base del delta (instalado o portable), **When** pulso Instalar versión, **Then** se descarga el parche (KB), se aplica, se verifica el SHA-256 firmado y Klipex se cierra y se reabre en la versión nueva; "Aplicaciones instaladas" muestra la versión nueva.
3. **Given** un exe distinto de la base, **Then** se descarga el instalador completo (instalado) o el exe completo (portable).
4. **Given** firma, tamaño o hash incorrectos, **Then** no se instala nada y se muestra el error.
5. **When** activo "Buscar actualizaciones automáticamente" en la bandeja, **Then** se busca al momento y después cada 12 h.

### User Story 4 - Proyecto ordenado para contribuir (Priority: P2)
Como colaborador, quiero un proceso principal en Rust organizado por capas (integración con Tauri, flujos de usuario, lógica pura con tests) y un único `src/` con las vistas.

**Acceptance Scenarios**:
1. `pnpm test` (vistas) y `pnpm test:rust` (lógica) pasan; la CI ejecuta ambos.
2. No queda código, dependencia ni workflow de Electron.

## Requirements

- **FR-001**: Toda la funcionalidad de Electron se mantiene; cada canal IPC de Electron tiene su equivalente en Rust con la misma validación (ver `contracts/ipc.md`).
- **FR-002**: Las vistas no acceden al sistema directamente: solo `ipc_send`, `ipc_invoke` y el comando binario `video_export`, limitados por ventana (`require_from`) y por las capabilities de Tauri.
- **FR-003**: CSP estricta aplicada por Tauri a todas las vistas; los videos se sirven por el protocolo `klipex-media` con ids opacos, nunca rutas.
- **FR-004**: Grabación con Windows Graphics Capture + Media Foundation (H.264/MP4) y audio del sistema por WASAPI loopback, sincronizado con relleno de silencio.
- **FR-005**: Manifiesto `latest.json` (esquema 2, ver `contracts/update-manifest.md`) firmado con Ed25519 en CI; la clave privada solo existe en el secreto `UPDATE_SIGNING_KEY`.
- **FR-006**: Orden de descarga: delta → instalador (versión instalada) → exe (portable). El resultado del delta debe coincidir con el SHA-256 firmado del exe nuevo.
- **FR-007**: El exe instalado por NSIS difiere del portable en la marca `__TAURI_BUNDLE_TYPE_VAR_` (3 bytes); el actualizador la normaliza para comparar y la restaura tras parchear.
- **FR-008**: Bandeja: mostrar barra, capturas, grabaciones, cola, configuraciones, reportar un problema, buscar actualizaciones, búsqueda automática, iniciar con el sistema y salir.
- **FR-009**: El reporte de errores guarda informe y capturas en `Documentos/Klipex/Reportes` y abre el correo redactado.
- **FR-010**: Release desde etiquetas `vX.Y.Z` en `dev` con solo: `Klipex-Setup.exe`, `Klipex-Portable.exe`, `Klipex-macOS-universal.dmg`, `Klipex-Linux-x86_64.AppImage`, `latest.json(.sig)`, el parche delta (si hay release anterior) y `SHA256SUMS.txt`.

## Success Criteria
- **SC-001**: Instalador de Windows ≤ 5 MB (antes ~95 MB).
- **SC-002**: Actualización 1.0.0 → 1.0.1 por delta de 279 bytes probada sobre la versión instalada: reemplazo, reapertura y versión en el registro.
- **SC-003**: 0 archivos de Electron en el repositorio; 0 avisos de clippy; tests de Rust y de vistas en verde.
- **SC-004**: Todas las releases anteriores sustituidas por `v1.0.0` (Tauri) publicada desde `dev`.

## Fuera de alcance
- Grabación de video, OCR y actualización automática en macOS y Linux (se compilan y abren, pero esas funciones avisan de que solo están en Windows).
- Firma de código (Authenticode / notarización): pendiente de SignPath.
