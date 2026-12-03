# Feature Specification: Instalador Profesional (Inno Setup), Actualizaciones Seguras, Segundo Plano y Splash Screen

**Feature Branch**: `005-desktop-installer-splash`  
**Created**: 2026-12-03  
**Updated**: 2026-12-03  
**Status**: Planned (v2 — Inno Setup + Auto-Updater + SHA-256 + SignPath)  

## Contexto del Programa
- **Nombre**: ScreenShot (`screenshot-rec`)
- **Versión base**: `1.0.0`
- **Descripción**: Aplicación open-source de capturas rápidas en segundo plano y anotaciones vectoriales en memoria.
- **Tecnología**: Electron `^42.11.18` / Node.js 22 (JavaScript CommonJS + HTML5 Canvas)
- **Licencia**: MIT (`LICENSE`)
- **Repositorio**: `https://github.com/ManriqueRecinos/ScreenShot`
- **Sistemas objetivo**: Windows 10/11 64 bits (`x64`) como instalador principal Inno Setup (más soporte multiplataforma macOS `.dmg`/`.zip` y Linux `.AppImage`)
- **Idiomas del instalador**: Español e Inglés

---

## User Scenarios & Testing

### User Story 1 — Asistente de Instalación Estándar Completo con Inno Setup (Priority: P1)
Como usuario final de Windows 10/11 (64 bits), quiero abrir `ScreenShot-Setup.exe` y recorrer un asistente de instalación clásico y confiable en español o inglés (Bienvenida, Licencia MIT con "Acepto", Carpeta destino con espacio requerido, Opciones adicionales limpias sin adware, Resumen, Progreso con Cancelar/Rollback y Finalización con "Ejecutar ScreenShot ahora" y enlace a notas de versión).

**Acceptance Scenarios**:
1. **Given** un equipo Windows 10/11 de 64 bits sin privilegios de administrador, **When** el usuario ejecuta `ScreenShot-Setup.exe`, **Then** el instalador se ejecuta por defecto en modo por usuario (`%LOCALAPPDATA%\Programs\ScreenShot`) sin exigir UAC (solicitando elevación únicamente si el usuario elige manualmente una ruta protegida como `C:\Program Files`).
2. **Given** el asistente abierto, **When** el usuario avanza por las pantallas, **Then** visualiza: (1) Bienvenida con nombre/versión/descripción, (2) Licencia MIT con casilla "Acepto", (3) Carpeta destino con botón Examinar y espacio requerido, (4) Tareas adicionales opcionales (acceso directo en Escritorio, Menú Inicio e iniciar con Windows — sin ningún software externo), (5) Resumen de opciones elegidas, (6) Progreso con Cancelar y rollback transaccional automático, y (7) Finalización con casilla "Ejecutar ScreenShot ahora" y opción para abrir las notas de la versión (`RELEASE_NOTES.md`).
3. **Given** ScreenShot en ejecución o una versión anterior instalada, **When** se abre el instalador o se ejecuta en modo silencioso (`ScreenShot-Setup.exe /VERYSILENT /DIR="..."`), **Then** detecta la instancia activa mediante `AppMutex`, ofrece cerrarla limpiamente, actualiza en el mismo directorio conservando la configuración del usuario y registra un log detallado de instalación.
4. **Given** la desinstalación desde "Aplicaciones y características", **When** el usuario desinstala ScreenShot, **Then** se eliminan binarios, accesos directos y entradas de registro, preguntando explícitamente si desea conservar o eliminar sus datos/preferencias de usuario (`%APPDATA%\screenshot-rec`).

### User Story 2 — Soporte Integrado de Actualizaciones Verificadas por SHA-256 (Priority: P1)
Como usuario con ScreenShot instalado, quiero poder comprobar e instalar nuevas versiones directamente desde la aplicación (automáticamente en segundo plano sin telemetría o manualmente desde el menú de bandeja / editor), descargando la actualización por HTTPS y verificando su integridad SHA-256 antes de actualizar.

**Acceptance Scenarios**:
1. **Given** ScreenShot ejecutándose, **When** el usuario pulsa `"Buscar actualizaciones..."` en el menú del System Tray (o menú `Configuración` del editor) o al cumplirse la verificación periódica no intrusiva contra `https://api.github.com/repos/ManriqueRecinos/ScreenShot/releases/latest`, **Then** compara semver contra `app.getVersion()` e informa si está al día o si existe una nueva versión mostrando sus notas de lanzamiento.
2. **Given** una nueva versión disponible en Windows y confirmación del usuario, **When** elige `"Descargar e instalar"`, **Then** `src/updater.js` descarga por HTTPS `ScreenShot-Setup.exe` y `SHA256SUMS.txt`, valida que el hash SHA-256 calculado coincida exactamente con el publicado, ejecuta el instalador en modo actualización rápida (`/SILENT /CLOSEAPPLICATIONS /RESTARTAPPLICATIONS`) y reinicia la nueva versión sin perder preferencias.

### User Story 3 — Seguridad, Checksums SHA-256 y Preparación de Firma Digital (SignPath) (Priority: P1)
Como mantenedor y usuario consciente de la seguridad, quiero que cada release publique un archivo `SHA256SUMS.txt`, que el script de Inno Setup y GitHub Actions incluyan un paso condicional de firma digital con sello de tiempo RFC 3161 listo para **SignPath Foundation**, y que la documentación explique cómo verificar el hash e instalar en modo silencioso.

**Acceptance Scenarios**:
1. **Given** la creación de un tag `v*`, **When** ejecuta `.github/workflows/release.yml`, **Then** compila la aplicación desde el código fuente (`electron-builder --win dir`), empaqueta `ScreenShot-Setup.exe` con Inno Setup (`ISCC.exe`), ejecuta el paso condicional de firma digital (activo si existen credenciales/configuración de firma, omitido limpiamente si aún no hay certificado), genera `SHA256SUMS.txt` para todos los binarios y sube todo a GitHub Releases con notas Markdown formateadas.
2. **Given** el repositorio público, **When** un usuario o revisor de SignPath inspecciona la documentación, **Then** encuentra `RELEASE_NOTES.md`, `docs/SIGNPATH.md` y la sección en `README.md` con pasos de instalación normal, silenciosa (`/VERYSILENT`), verificación `Get-FileHash -Algorithm SHA256` y aviso transparente sobre Windows SmartScreen.

### User Story 4 — Splash Screen, Segundo Plano Real y Sitio Web de Descarga (Priority: P1)
*(Ya implementada en base v1 y mantenida)*: Pantalla de carga con logo y nombre (`src/splash.html`), instancia única con `AppMutex` + `requestSingleInstanceLock`, persistencia en System Tray y sitio web en `docs/index.html`.

---

## Functional Requirements

- **FR-001**: Crear `build/installer.iss` (Inno Setup 6, comentado en detalle) con soporte bilingüe (`Spanish.isl` y `English.isl`), `ArchitecturesAllowed=x64compatible`, `ArchitecturesInstallIn64BitMode=x64compatible`, `MinVersion=10.0`, `PrivilegesRequired=lowest`, `PrivilegesRequiredOverridesAllowed=dialog`, `AppMutex=com.manriquerecinos.screenshot.mutex`, `CloseApplications=yes`, `SetupLogging=yes` y las 8 vistas del asistente (Bienvenida, Licencia `LICENSE`, Directorio destino, Tareas adicionales sin opciones ajenas, Resumen, Progreso con rollback, Finalización con ejecutar ahora y ver `RELEASE_NOTES.md`). *(Nota: Componentes se omite por no aplicar al ser un único paquete cohesivo sin módulos separables, documentado explícitamente).*
- **FR-002**: `src/main.js` MUST crear en Windows un Named Mutex nativo o coordinación compatible con `CloseApplications` / `WM_CLOSE` de Inno Setup (y manejar el cierre limpio al recibir señal de cierre del instalador) además de `app.requestSingleInstanceLock()`.
- **FR-003**: `build/installer.iss` MUST incluir `[Code]` en Pascal Script para verificar espacio libre, detectar instalaciones previas informando actualización in-place y preguntar al desinstalar (`CurUninstallStepChanged(usUninstall)`) si el usuario desea eliminar también la carpeta de configuración `%APPDATA%\screenshot-rec`.
- **FR-004**: Crear `src/updater.js` e integrarlo en `src/main.js`, `src/preload.js`, `src/editor.html` y `src/editor.js` para consultar actualizaciones vía HTTPS en GitHub Releases, mostrar notas de versión, descargar el instalador en `%TEMP%`, verificar su hash contra `SHA256SUMS.txt` (en Windows lanza actualización asistida `/SILENT`; en macOS/Linux abre la descarga verificada en Releases) y guardar preferencias básicas (ej. `autoCheckUpdates`) en `app.getPath('userData')/settings.json`.
- **FR-005**: Actualizar `.github/workflows/release.yml` para compilar Windows desempaquetado (`pnpm pack:win` -> `dist/win-unpacked`), compilar `ScreenShot-Setup.exe` con Inno Setup (`iscc build/installer.iss`), incluir el paso condicional de firma digital con timestamp RFC 3161 (`signtool.exe sign /tr http://timestamp.digicert.com /td sha256 /fd sha256`), generar `SHA256SUMS.txt` consolidado y publicar todos los artefactos en GitHub Releases.
- **FR-006**: Entregar `RELEASE_NOTES.md` (empaquetado también en el instalador), `docs/SIGNPATH.md` (guía para aplicar e integrar SignPath Foundation) y actualizar `README.md` y `docs/index.html` con instrucciones de instalación silenciosa, verificación SHA-256 y aviso de SmartScreen.

## Success Criteria

- **SC-001**: `ISCC.exe build/installer.iss` genera `dist/ScreenShot-Setup.exe` con las vistas completas del asistente en español e inglés, instalación sin admin por defecto, instalación silenciosa `/VERYSILENT`, rollback ante cancelación y desinstalación limpia con opción de conservar configuración.
- **SC-002**: `SHA256SUMS.txt` se genera y adjunta automáticamente en GitHub Releases junto a los instaladores, y el actualizador integrado rechaza cualquier binario cuyo SHA-256 no coincida.
