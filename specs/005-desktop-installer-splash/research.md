# Phase 0 Research: Instalador Inno Setup, Actualizador con SHA-256 y Preparación SignPath (`005-desktop-installer-splash`)

## R1. Selección de Herramienta de Instalador para Windows: Inno Setup 6 vs NSIS vs WiX

- **Decision**: Elegir **Inno Setup 6** (`build/installer.iss`) compilando sobre el directorio desempaquetado generado por `electron-builder --win dir` (`dist/win-unpacked`), manteniendo además `ScreenShot-Portable.exe` para usuarios que prefieran portable.
- **Rationale (Justificación)**:
  1. **Asistente completo de escritorio**: El NSIS prefabricado de `electron-builder` omite pantallas clave (resumen previo "Listo para instalar", visor de notas de versión al finalizar, selector limpio por usuario/máquina `PrivilegesRequiredOverridesAllowed=dialog`, rollback transaccional nativo y log automático `SetupLogging=yes`). Inno Setup 6 incluye las vistas estándar de Windows de fábrica en **Español (`Spanish.isl`) e Inglés (`English.isl`)**.
  2. **Cero dependencias externas en Windows**: Electron empaqueta su propio runtime Chromium + Node.js + V8 autocontenido en `dist/win-unpacked`, por lo que **no requiere instalar .NET ni Visual C++ Redistributable** en la máquina del usuario (simplificando drásticamente los chequeos previos y evitando fallos offline).
  3. **Preinstalado en GitHub Actions**: Los runners `windows-latest` de GitHub Actions ya traen instalado Inno Setup 6 en `C:\Program Files (x86)\Inno Setup 6\ISCC.exe`, haciendo el build en CI rápido, determinista y fácil de auditar por **SignPath Foundation**.
- **Alternatives considered**:
  - **NSIS (`electron-builder`)**: Rechazado como instalador principal porque requeriría decenas de macros `.nsh` frágiles para emular licencia + resumen + log + diálogo de datos al desinstalar + override sin admin.
  - **WiX Toolset (`.msi`)**: Rechazado por sintaxis XML excesivamente verbosa y menor flexibilidad visual en asistentes por usuario sin privilegios elevados.

## R2. Cierre Limpio de Aplicación en Ejecución durante Instalación/Actualización

- **Decision**: Configurar en `build/installer.iss` `CloseApplications=yes`, `CloseApplicationsFilter=*.exe,*.dll` y `RestartApplications=yes`, y en `src/main.js` permitir cierre limpio cuando Windows/Restart Manager envía cierre a la aplicación (sin bloquear `before-quit` / `WM_CLOSE`), además de usar `AppId={{D8A4E2F1-9C3B-4A7E-8B12-5F6E9A0C1D23}}` fijo para que toda versión nueva detecte automáticamente la versión previa y actualice sobre la misma ruta sin duplicar entradas en "Aplicaciones y características".
- **Rationale**: El Restart Manager de Windows usado por Inno Setup (`CloseApplications=yes`) detecta automáticamente si `ScreenShot.exe` mantiene bloqueados archivos en el directorio de instalación, pregunta al usuario si desea cerrarlo (o lo cierra automáticamente con `/CLOSEAPPLICATIONS` durante una actualización), actualiza los archivos con soporte de rollback y vuelve a iniciarlo.
- **Alternatives considered**:
  - Matar el proceso con `taskkill /F` desde `[Code]`: Rechazado porque es abrupto y pierde el soporte nativo de Restart Manager de Windows.

## R3. Arquitectura del Sistema de Actualizaciones (`src/updater.js`)

- **Decision**: Implementar un módulo nativo sin dependencias externas (`src/updater.js`) usando `https` de Node/Electron contra `https://api.github.com/repos/ManriqueRecinos/ScreenShot/releases/latest`:
  1. **Privacidad / Cero telemetría**: Solo realiza una petición `GET` estándar HTTPS a la API pública de GitHub Releases (respetando una preferencia `autoCheckUpdates: true/false` guardada en `%APPDATA%\screenshot-rec\settings.json`).
  2. **Flujo de verificación e integridad**:
     - Compara semver entre `app.getVersion()` y `release.tag_name`.
     - Si hay actualización disponible, muestra un diálogo con la versión nueva y resumen de notas, ofreciendo **Actualizar ahora**, **Ver en GitHub** o **Más tarde**.
     - En Windows (instalación estándar), descarga `ScreenShot-Setup.exe` y `SHA256SUMS.txt` por HTTPS al directorio temporal, calcula `crypto.createHash('sha256')` del `.exe` descargado y verifica que coincida con la entrada de `SHA256SUMS.txt`.
     - Si el hash es válido, lanza `spawn(installerPath, ['/SILENT', '/CLOSEAPPLICATIONS', '/NORESTART'], { detached: true, stdio: 'ignore' })` (con relanzamiento de `ScreenShot.exe` al finalizar) y ejecuta `app.quit()`.
     - En modo Portable, macOS o Linux, abre la página o descarga verificada para que el usuario reemplace su paquete según el estándar de su plataforma.
- **Rationale**: `electron-updater` exige `latest.yml` específico de NSIS y falla en Windows/macOS cuando el binario aún no cuenta con firma digital (`publisherName` mismatch). Un actualizador basado en GitHub Releases HTTPS + validación estricta `SHA256SUMS.txt` + Inno Setup `/SILENT` funciona hoy mismo sin certificado y seguirá funcionando de forma aún más fluida cuando se active la firma de SignPath Foundation.
- **Alternatives considered**:
  - `electron-updater`: Descartado porque depende del target NSIS interno de `electron-builder` y bloquea actualizaciones mientras el certificado de SignPath esté en trámite.

## R4. Firma Digital Condicional (SignPath Foundation) y `SHA256SUMS.txt`

- **Decision**:
  1. En `build/installer.iss`, soportar definición opcional `/DSignToolCmd=...` por línea de comandos para firmar tanto el desinstalador (`SignedUninstaller=yes` cuando haya firma) como el instalador resultante.
  2. En `.github/workflows/release.yml`:
     - Compilar en matriz (`windows-latest`, `macos-latest`, `ubuntu-latest`), subiendo artefactos de build y consolidándolos en un job final `publish-release` que:
       - Ejecuta un paso condicional de firma (`signtool.exe sign /tr http://timestamp.digicert.com /td sha256 /fd sha256`) si está configurado el secreto `WINDOWS_PFX_BASE64` (o punto de integración con `signpath/github-action-submit-signing-request@v1` comentado y listo para activar).
       - Calcula `SHA256SUMS.txt` unificado con los hashes SHA-256 de **todos** los instaladores de las 3 plataformas.
       - Publica de una sola vez todos los instaladores + `SHA256SUMS.txt` en GitHub Releases.
- **Rationale**: SignPath Foundation requiere que los binarios se construyan de forma reproducible en GitHub Actions desde el código fuente público y audita el workflow de CI. Separar `build` y `publish-release` permite generar un único `SHA256SUMS.txt` exacto para todos los archivos del release y facilita enchufar SignPath en un único punto.
