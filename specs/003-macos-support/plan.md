# Implementation Plan: Compatibilidad Nativa con macOS

**Branch**: `003-macos-support` | **Date**: 2026-12-03 | **Spec**: [spec.md](file:///home/antigravity/ManriqueRecinos/ScreenShot/specs/003-macos-support/spec.md)

## Technical Context
- **Permisos macOS (`darwin`)**: Usar `systemPreferences.getMediaAccessStatus('screen')` y `shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture')` cuando el permiso esté denegado.
- **Gestión de Ventanas en `darwin`**:
  - `toolbarWindow` y `cropWindow`: `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })` para aparecer sobre apps a pantalla completa en macOS.
  - `editorWindow`: Adaptar etiquetas de atajos (`⌘` en lugar de `Ctrl` cuando `navigator.platform` sea Mac) y menú nativo de aplicación en macOS (`Menu.setApplicationMenu`).
  - Bandeja (`Tray`): Icono monocromático `setTemplateImage(true)` en macOS para adaptarse automáticamente a modo claro/oscuro de la barra superior.
- **Build (`electron-builder`)**:
  - Crear `build/entitlements.mac.plist` con permisos estándar para Electron en macOS.
  - Agregar script `dist:mac` (`electron-builder --mac`) y configuración `mac` (`dmg` + `zip`, `category: public.app-category.photography`, `hardenedRuntime: true`, `gatekeeperAssess: false`).
