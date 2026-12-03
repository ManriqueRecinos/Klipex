# Data Model: Ciclo de Arranque, Segundo Plano y Artefactos de Distribución (`005-desktop-installer-splash`)

## 1. `AppStartupState` (Estado del Proceso Principal en `src/main.js`)

| Propiedad | Tipo | Origen | Regla de Validación |
|-----------|------|--------|---------------------|
| `hasSingleInstanceLock` | `boolean` | `app.requestSingleInstanceLock()` | Si es `false`, ejecutar `app.quit()` inmediatamente sin inicializar ventanas ni atajos |
| `isHiddenStartup` | `boolean` | `process.argv.includes('--hidden')` | Si es `true`, omitir `splashWindow` y mantener `toolbarWindow` oculta en el System Tray |
| `openAtLogin` | `boolean` | `app.getLoginItemSettings().openAtLogin` | Disponible en `win32` y `darwin` cuando `app.isPackaged === true` (deshabilitado con nota en modo dev para no registrar `electron.exe`) |
| `splashMinDurationMs` | `number` | Constante `1400` | Entero en rango `1000..2000`; `splashWindow` se cierra cuando se cumplen tanto `toolbarWindow` `did-finish-load` como `splashMinDurationMs` |

## 2. Flujo de Transición de Estados de Inicio y Segundo Plano

```text
[PROCESS_START]
  │
  ├──(!hasSingleInstanceLock)──► [EXIT_DUPLICATE] (instancia principal recibe 'second-instance' y muestra toolbarWindow)
  │
  ▼ (hasSingleInstanceLock === true & app.whenReady())
[INITIALIZING] (crea Tray + registra Alt+S / Ctrl+Shift+S + crea toolbarWindow oculta)
  │
  ├──(isHiddenStartup === true)──────────────────────► [RUNNING_IN_TRAY]
  │                                                      ▲          │
  ▼ (isHiddenStartup === false)                          │ (Min)    ▼ (Clic Tray / 2da instancia)
[SHOWING_SPLASH] (muestra splashWindow 380x260)          │     [TOOLBAR_VISIBLE]
  │ (toolbar did-finish-load && 1400ms cumplidos)        │          │
  ▼                                                      └──────────┘
[TOOLBAR_VISIBLE] (cierra splashWindow y muestra toolbarWindow)
  │
  ▼ (Menú Tray -> Salir / Botón Salir)
[QUITTING] (unregisterAll shortcuts -> app.quit())
```

## 3. `ReleaseArtifactManifest` (Artefactos Empaquetados por `electron-builder`)

| Plataforma | Target | Nombre de Archivo (`artifactName`) | URL Permanente en GitHub Releases |
|------------|--------|------------------------------------|-----------------------------------|
| Windows (Instalador) | `nsis` | `ScreenShot-Setup.exe` | `.../releases/latest/download/ScreenShot-Setup.exe` |
| Windows (Portable) | `portable` | `ScreenShot-Portable.exe` | `.../releases/latest/download/ScreenShot-Portable.exe` |
| macOS (Apple Silicon) | `dmg` (`arm64`) | `ScreenShot-macOS-arm64.dmg` | `.../releases/latest/download/ScreenShot-macOS-arm64.dmg` |
| macOS (Intel) | `dmg` (`x64`) | `ScreenShot-macOS-x64.dmg` | `.../releases/latest/download/ScreenShot-macOS-x64.dmg` |
| Linux | `AppImage` | `ScreenShot-Linux-x86_64.AppImage` | `.../releases/latest/download/ScreenShot-Linux-x86_64.AppImage` |
