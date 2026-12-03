# Tasks: Compatibilidad Nativa con macOS (`003-macos-support`)

- [ ] T001 Agregar verificación nativa de permisos de pantalla en macOS (`systemPreferences.getMediaAccessStatus('screen')`) con diálogo y acceso directo a Ajustes del Sistema en `src/main.js`
- [ ] T002 Adaptar ventanas (`setVisibleOnAllWorkspaces`), icono `TemplateImage` en `Tray` y `Menu.setApplicationMenu` nativo para `process.platform === 'darwin'` en `src/main.js`
- [ ] T003 Adaptar etiquetas visuales de atajos (`⌘` vs `Ctrl` / `⌥` vs `Alt`) automáticamente en `src/editor.html` y `src/crop.html`
- [ ] T004 Crear `build/entitlements.mac.plist` y actualizar `package.json` con `dist:mac` y configuración nativa de `electron-builder` para macOS (`arm64` + `x64`)
- [ ] T005 Agregar job de validación/build multiplataforma en `.github/workflows/` o verificar sintaxis con `node --check`
