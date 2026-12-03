# Phase 0 Research: Instalador, Segundo Plano, Splash Screen y Sitio de Descarga (`005-desktop-installer-splash`)

## R1. Configuración de Instalador NSIS y Nombres Estables de Artefactos

- **Decision**: Configurar `electron-builder` en `package.json` con:
  - `build.files`: `["src/**/*", "assets/**/*", "package.json"]`
  - `build.icon`: `"assets/logo.png"` (PNG `1024×1024`, convertido automáticamente por `electron-builder` a `.ico` multi-resolución para Windows y `.icns` para macOS).
  - `build.nsis`: `{ "oneClick": false, "perMachine": false, "allowToChangeInstallationDirectory": true, "createDesktopShortcut": true, "createStartMenuShortcut": true, "shortcutName": "ScreenShot", "runAfterFinish": true, "artifactName": "ScreenShot-Setup.${ext}" }`.
  - `build.portable`: `{ "artifactName": "ScreenShot-Portable.${ext}" }`.
  - Nombres estables también para Linux (`ScreenShot-Linux-x86_64.AppImage`) y macOS (`ScreenShot-macOS-${arch}.${ext}`).
- **Rationale**:
  1. `assets/**/*` faltaba en `build.files`; sin ello, cualquier referencia a `assets/logo.png` en `splash.html` o `main.js` fallaría al instalar el `.exe` empaquetado en `app.asar`.
  2. `oneClick: false` cumple el requerimiento de mostrar un instalador real que solicite instalar la aplicación como app de escritorio tradicional.
  3. Usar `artifactName` sin `${version}` en `ScreenShot-Setup.exe` permite usar la URL estática oficial de GitHub `https://github.com/ManriqueRecinos/ScreenShot/releases/latest/download/ScreenShot-Setup.exe` en cualquier sitio web sin tener que editar el HTML en cada nueva versión.
- **Alternatives considered**:
  - `oneClick: true` (default de NSIS): Rechazado porque instala sin asistente ni confirmación del usuario.
  - `Squirrel.Windows`: Rechazado porque no permite elegir directorio y es más pesado que NSIS.

## R2. Arquitectura de Ejecución en Segundo Plano (`Single Instance` + `Tray` + `Auto-Launch`)

- **Decision**:
  1. Invocar `const gotTheLock = app.requestSingleInstanceLock()` al inicio de `src/main.js`. Si `!gotTheLock`, llamar `app.quit()` antes de crear ventanas o cachés.
  2. Escuchar `app.on('second-instance', ...)` para mostrar y enfocar `toolbarWindow` si el usuario vuelve a lanzar el acceso directo cuando ya está en segundo plano.
  3. Cambiar `app.on('window-all-closed', ...)` para que **no** cierre la aplicación en Windows/Linux, ya que ScreenShot es una utilidad residente en System Tray cuyos atajos globales (`Alt+S`, `Ctrl+Shift+S`) deben permanecer activos aunque se cierren todas las ventanas.
  4. Añadir un ítem checkbox `Iniciar con el sistema` en el menú del `Tray` (en Windows y macOS, y solo cuando `app.isPackaged` sea `true` o soportado por Electron `app.setLoginItemSettings({ openAtLogin, args: ['--hidden'] })`).
- **Rationale**: Resuelve de raíz el choque de caché (`Unable to move the cache: Acceso denegado`) al abrir dos veces el ejecutable y convierte la app en un verdadero servicio ligero de escritorio en segundo plano.
- **Alternatives considered**:
  - Usar paquete externo `auto-launch`: Rechazado porque Electron ya provee nativamente `app.setLoginItemSettings` en Windows y macOS sin agregar dependencias externas.

## R3. Diseño y Sincronización del Splash Screen (`src/splash.html`)

- **Decision**: Crear `src/splash.html` usando `theme.css` (`Plus Jakarta Sans` y paleta `#081f2b` / `#3499cb` / `#d9eaf2`) mostrando `../assets/logo.png`, el título **ScreenShot**, la versión `vX.Y.Z` (vía `createWebPreferences()`) y una barra de carga indeterminada fluida. En `main.js`:
  - Si `process.argv.includes('--hidden')`, omitir tanto `splashWindow` como `toolbarWindow.show()` para un arranque 100% silencioso en bandeja.
  - En inicio normal: crear `splashWindow` (`width: 380, height: 260, frame: false, resizable: false, alwaysOnTop: true, center: true, skipTaskbar: true, backgroundColor: '#081f2b'`) y crear `toolbarWindow` con `show: false`.
  - Esperar `Promise.all([toolbarLoadedPromise, delay(1400)])`, luego mostrar `toolbarWindow` y destruir `splashWindow`.
- **Rationale**: Garantiza feedback visual inmediato con la identidad de marca mientras Electron inicializa las vistas y atajos en segundo plano, sin retrasar artificialmente más de ~1.4 segundos y sin molestar en arranques automáticos de sistema.
- **Alternatives considered**:
  - Splash con imagen estática nativa NSIS únicamente: Rechazado porque solo se vería al instalar y no cada vez que se abre la aplicación.

## R4. Sitio Web de Descarga Lista para Producción (`docs/` + GitHub Pages)

- **Decision**: Crear `docs/index.html` (con copia de `docs/logo.png`) diseñado con la misma estética oscura/azul de ScreenShot, detección automática de plataforma (`navigator.userAgent`) para destacar el instalador principal (`ScreenShot-Setup.exe` en Windows, `.dmg` en macOS, `.AppImage` en Linux) apuntando a `https://github.com/ManriqueRecinos/ScreenShot/releases/latest/download/...`, y agregar `.github/workflows/pages.yml` para despliegue automático en GitHub Pages además de actualizar `README.md`.
- **Rationale**: Permite compartir un enlace web limpio (`https://manriquerecinos.github.io/ScreenShot/`) donde cualquier persona descarga el instalador con un clic sin navegar por código fuente, sin costo de hosting ni mantenimiento manual.
- **Alternatives considered**:
  - Servidor backend propio: Rechazado por innecesario; GitHub Releases + GitHub Pages entregan CDN global gratuito y HTTPS automático.
