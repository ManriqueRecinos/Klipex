# Tasks: Compatibilidad Nativa con macOS (`003-macos-support`)

- [x] T001 Agregar verificación nativa de permisos de pantalla en macOS (`systemPreferences.getMediaAccessStatus('screen')`) con diálogo y acceso directo a Ajustes del Sistema en `src/main.js`
- [x] T002 Adaptar ventanas (`setVisibleOnAllWorkspaces`, `titleBarStyle: 'hidden'`, semáforos nativos), icono `TemplateImage` en `Tray` y `Menu.setApplicationMenu` nativo para `process.platform === 'darwin'` en `src/main.js`
- [x] T003 Adaptar etiquetas visuales de atajos (`⌘` vs `Ctrl` / `⌥` vs `Alt`) y espaciado de semáforos automáticamente en `src/preload.js`, `src/editor.css` y `src/editor.js`
- [x] T004 Crear `build/entitlements.mac.plist` y actualizar `package.json` con `dist:mac` y configuración nativa de `electron-builder` para macOS (`arm64` + `x64`)
- [x] T005 Crear workflow `.github/workflows/build-macos.yml` para compilar `.dmg` y `.zip` en `macos-latest` y verificar sintaxis con `node --check`
