# Feature Specification: Instalador de Escritorio, Ejecución en Segundo Plano, Pantalla de Carga (Splash) y Web de Descarga

**Feature Branch**: `005-desktop-installer-splash`  
**Created**: 2026-12-03  
**Status**: Planned  

## User Scenarios & Testing

### User Story 1 — Pantalla de Carga (Splash Screen) con Logo y Nombre al Iniciar (Priority: P1)
Como usuario de ScreenShot, quiero que al abrir la aplicación aparezca una pantalla de carga elegante centrada con el logo oficial (`assets/logo.png`), el nombre **ScreenShot**, su versión y una barra de carga animada mientras se inicializan la barra flotante, el System Tray y los atajos globales.

**Acceptance Scenarios**:
1. **Given** la aplicación cerrada, **When** el usuario abre ScreenShot manualmente (`pnpm start` o acceso directo instalado), **Then** se muestra inmediatamente `splashWindow` centrada con el logo, el título **ScreenShot** y animación de progreso, y una vez lista la barra flotante (tras ~1.4 s), `splashWindow` se cierra suavemente dando paso a `toolbarWindow`.
2. **Given** la opción "Iniciar con el sistema" activa (`--hidden`), **When** inicia sesión el sistema operativo, **Then** la app arranca silenciosamente en segundo plano (System Tray) sin interrumpir con el splash screen.

### User Story 2 — Ciclo de Vida Real en Segundo Plano e Instancia Única (Priority: P1)
Como usuario con la aplicación instalada en mi PC, quiero que ScreenShot permanezca activa en segundo plano (System Tray) sin cerrarse accidentalmente al cerrar ventanas, que no permita abrir instancias duplicadas que bloqueen el caché, y que me permita activar o desactivar el inicio automático con el sistema.

**Acceptance Scenarios**:
1. **Given** ScreenShot corriendo minimizada en el System Tray, **When** el usuario vuelve a ejecutar el acceso directo del Escritorio o Menú Inicio, **Then** no se crea un segundo proceso ni error de caché GPU; en su lugar, la instancia existente muestra y enfoca la barra flotante.
2. **Given** el editor cerrado y la barra flotante oculta en el System Tray, **When** no quedan ventanas visibles, **Then** la aplicación continúa viva en segundo plano respondiendo a `Alt + S` y `Ctrl + Shift + S` hasta que el usuario seleccione explícitamente **Salir**.
3. **Given** el menú contextual del icono en el System Tray (Windows/macOS), **When** el usuario marca **Iniciar con el sistema**, **Then** se registra en el arranque de sesión (`app.setLoginItemSettings`) con argumento `--hidden`.

### User Story 3 — Instalador Todo-en-Uno con Asistente e Icono Oficial (Priority: P1)
Como usuario final que descarga ScreenShot, quiero ejecutar un único instalador (`ScreenShot-Setup.exe` en Windows / `.dmg` en macOS / `.AppImage` en Linux) que muestre el asistente de instalación con el icono oficial de ScreenShot, permita elegir directorio, cree accesos directos en Escritorio y Menú Inicio, e inicie la aplicación al terminar.

**Acceptance Scenarios**:
1. **Given** el paquete compilado con `pnpm dist:win`, **When** el usuario abre `ScreenShot-Setup.exe`, **Then** aparece el asistente NSIS (`oneClick: false`) con el icono oficial `assets/logo.png`, crea accesos directos para **ScreenShot** e inicia la app con todos los recursos (`src/**/*` y `assets/**/*`) empaquetados dentro de `app.asar`.
2. **Given** un push de tag `v*`, **When** corre `.github/workflows/release.yml`, **Then** se publican en GitHub Releases artefactos con nombres predecibles (`ScreenShot-Setup.exe`, `ScreenShot-Portable.exe`, `.dmg`, `.AppImage`) aptos para enlaces permanentes `/releases/latest/download/...`.

### User Story 4 — Sitio Web de Descarga Directa y Enlaces en Repositorio (Priority: P2)
Como visitante o usuario nuevo, quiero entrar a un sitio web del proyecto (GitHub Pages) o al `README.md` del repositorio y descargar con un solo clic el instalador correspondiente a mi sistema operativo.

**Acceptance Scenarios**:
1. **Given** el sitio web estático en `docs/index.html` desplegado con GitHub Pages, **When** un usuario entra desde Windows, macOS o Linux, **Then** la página resalta automáticamente el instalador recomendado para su plataforma y ofrece descargas directas para las demás plataformas desde GitHub Releases.

## Functional Requirements

- **FR-001**: `package.json` MUST incluir `"assets/**/*"` dentro de `build.files` y configurar `"icon": "assets/logo.png"` para que el logo esté disponible tanto en el instalador/ejecutable como en `splash.html` y `Tray` dentro del paquete `asar`.
- **FR-002**: `package.json` MUST configurar `build.nsis` con `oneClick: false`, `perMachine: false`, `allowToChangeInstallationDirectory: true`, `createDesktopShortcut: true`, `createStartMenuShortcut: true`, `runAfterFinish: true` y `artifactName: "ScreenShot-Setup.${ext}"`, además de `build.portable.artifactName: "ScreenShot-Portable.${ext}"`.
- **FR-003**: `src/main.js` MUST implementar `app.requestSingleInstanceLock()` antes de `app.whenReady()`, terminando instancias duplicadas inmediatamente y restaurando `toolbarWindow` en el evento `second-instance`.
- **FR-004**: `src/main.js` MUST mantener el proceso activo en segundo plano cuando todas las ventanas se cierren (`window-all-closed` no debe llamar `app.quit()` mientras la app siga en el Tray) y exponer la opción `Iniciar con el sistema` en el menú del Tray para `win32` y `darwin`.
- **FR-005**: `src/splash.html` y `src/main.js` MUST mostrar una ventana de carga sin bordes centrada (`380×260`) con `assets/logo.png`, el nombre `ScreenShot`, la versión y una barra animada al iniciar manualmente (omitiéndola si `process.argv` incluye `--hidden`), cerrándola suavemente tras cargar `toolbarWindow`.
- **FR-006**: `docs/index.html` (junto con `.github/workflows/pages.yml` y actualización de `README.md`) MUST proveer una página web de descarga con detección de SO y enlaces directos a `/releases/latest/download/...`.

## Success Criteria

- **SC-001**: Abrir ScreenShot dos veces seguidas produce 0 errores de caché y reutiliza la instancia en segundo plano.
- **SC-002**: `pnpm dist:win` genera `dist/ScreenShot-Setup.exe` y `dist/ScreenShot-Portable.exe` sin errores, empaquetando `assets/logo.png` y mostrando el splash screen al abrir la app instalada.
