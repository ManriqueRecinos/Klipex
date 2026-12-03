# Feature Specification: Compatibilidad Nativa con macOS

**Feature Branch**: `003-macos-support`  
**Created**: 2026-12-03  
**Status**: Draft  

## User Scenarios & Testing

### User Story 1 — Permisos Nativos de Grabación de Pantalla en macOS (Priority: P1)
Como usuario de macOS, quiero que la aplicación verifique el permiso nativo de **Screen Recording** (`systemPreferences.getMediaAccessStatus('screen')`) antes de capturar y me guíe claramente a `Ajustes del Sistema → Privacidad y seguridad → Grabación de pantalla` si aún no está concedido.

### User Story 2 — Comportamiento Nativo de Dock, Menú y Ventanas en macOS (Priority: P1)
Como usuario de macOS, quiero que:
- Los atajos funcionen de forma natural (`Option + S` / `Alt + S` para recorte y `Cmd + Shift + S` para pantalla completa).
- En la ventana de recorte (`Alt + S`), la ventana cubra todos los Spaces/escritorios activos (`setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })`) y la barra superior de macOS.
- En el editor (`Cmd + Shift + S`), se respeten los semáforos nativos de macOS (`titleBarStyle: 'hiddenInset'`) o controles limpios sin solaparse, y el menú nativo de macOS (`Menu.setApplicationMenu`) incluya `ScreenShot`, `Archivo` y `Edición`.
- Al cerrar todas las ventanas, la app permanezca activa en la barra de estado / Dock según el estándar de macOS (`process.platform === 'darwin'`).

### User Story 3 — Empaquetado Universal `.dmg` / `.zip` para Apple Silicon e Intel (Priority: P2)
Como desarrollador, quiero que `electron-builder` esté configurado con `entitlements.mac.plist` y targets `dmg` + `zip` (`x64` y `arm64`) listos para compilar con `pnpm dist:mac`.
