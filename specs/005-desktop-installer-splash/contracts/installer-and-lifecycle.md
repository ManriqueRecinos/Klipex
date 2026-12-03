# Contratos de Instalador Inno Setup, Actualizador y CI/CD (`005-desktop-installer-splash`)

## 1. Contrato de Línea de Comandos del Instalador (`ScreenShot-Setup.exe`)

Generado con **Inno Setup 6** (`build/installer.iss`):

| Modo / Parámetro | Ejemplo de Invocación | Comportamiento |
|------------------|----------------------|----------------|
| Interactivo (GUI) | `ScreenShot-Setup.exe` | Muestra selector Español/Inglés y las vistas completas del asistente. |
| Silencioso estándar | `ScreenShot-Setup.exe /SILENT` | Muestra solo barra de progreso sin preguntas; usado por el auto-actualizador (`src/updater.js`). |
| Completamente silencioso | `ScreenShot-Setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART` | Cero ventanas emergentes (ideal para despliegue desatendido o scripts). |
| Ruta personalizada | `ScreenShot-Setup.exe /VERYSILENT /DIR="D:\Apps\ScreenShot"` | Instala silenciosamente en la ruta indicada. |
| Log de diagnóstico | `ScreenShot-Setup.exe /LOG="C:\Temp\screenshot-install.log"` | Además del log por defecto en `%TEMP%\Setup Log YYYY-MM-DD #NNN.txt`, escribe en la ruta indicada. |
| Modo por usuario / global | `/CURRENTUSER` (default) o `/ALLUSERS` | Instala sin UAC por usuario o solicita Admin para todos los usuarios. |

## 2. Contrato de Directivas Clave en `build/installer.iss`

- `AppId={{D8A4E2F1-9C3B-4A7E-8B12-5F6E9A0C1D23}}` (constante entre versiones para actualizar in-place sin duplicar).
- `ArchitecturesAllowed=x64compatible` y `ArchitecturesInstallIn64BitMode=x64compatible`.
- `MinVersion=10.0` (verifica Windows 10/11 de 64 bits antes de iniciar).
- `PrivilegesRequired=lowest` y `PrivilegesRequiredOverridesAllowed=dialog commandline`.
- `CloseApplications=yes` y `RestartApplications=yes` (detecta si ScreenShot está abierto y pide cerrarlo antes de continuar).
- `SetupLogging=yes` (genera archivo `.log` siempre).
- `LicenseFile=..\LICENSE` y `InfoAfterFile` / `run` post-install opcional para `RELEASE_NOTES.md`.
- Hook condicional `#ifdef SignToolCmd` -> `SignTool=customsign` + `SignedUninstaller=yes` usando sello de tiempo RFC 3161 (`http://timestamp.digicert.com`).

## 3. Contrato IPC y Menú de Actualizaciones (`src/updater.js` ↔ `src/main.js` ↔ `src/editor.js`)

- **Menú System Tray**:
  - `Buscar actualizaciones...` -> invoca `checkForUpdates({ manual: true })`.
- **Menú Configuración en Editor (`src/editor.html`)**:
  - `Buscar actualizaciones...` -> invoca `window.electronAPI.checkForUpdates()`.
- **Verificación de Seguridad obligatoria en `src/updater.js`**:
  1. Solo sigue redirecciones `https://` hacia dominios oficiales de GitHub (`github.com`, `objects.githubusercontent.com`, `api.github.com`).
  2. Descarga `SHA256SUMS.txt` y `ScreenShot-Setup.exe`.
  3. Verifica `sha256(ScreenShot-Setup.exe) === expectedHash`; si difiere, elimina el archivo temporal y muestra error de integridad.

## 4. Contrato de Pipeline CI/CD (`.github/workflows/release.yml`)

1. **Job `build-windows` (`windows-latest`)**:
   - `pnpm install --frozen-lockfile`
   - `pnpm run pack:win` (`electron-builder --win dir --publish never` + `portable`)
   - Compila `ScreenShot.ico` (generado desde `assets/logo.png` en `build/icon.ico` o por script Node sin dependencias) y ejecuta `"C:\Program Files (x86)\Inno Setup 6\ISCC.exe" /DMyAppVersion=${VERSION} build/installer.iss` -> produce `dist/ScreenShot-Setup.exe`.
   - Paso condicional de firma digital (`if: env.WINDOWS_PFX_BASE64 != ''` + bloque preparado para SignPath Foundation).
2. **Jobs `build-macos` (`macos-latest`) y `build-linux` (`ubuntu-latest`)**:
   - Compilan `.dmg`, `.zip` y `.AppImage`.
3. **Job `publish-release` (`ubuntu-latest`, `needs: [build-windows, build-macos, build-linux]`)**:
   - Descarga todos los artefactos compilados.
   - Genera `SHA256SUMS.txt` con `sha256sum` para cada instalador/paquete.
   - Publica en GitHub Releases los binarios + `SHA256SUMS.txt` + notas Markdown con tabla de verificación.
