# Implementation Plan: Instalador Profesional (Inno Setup), Sistema de Actualizaciones, SHA-256 y Preparación SignPath

**Branch**: `005-desktop-installer-splash` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-desktop-installer-splash/spec.md`

## Summary

Actualizar el sistema de distribución de **ScreenShot** en Windows reemplazando el instalador básico por un asistente completo de **Inno Setup 6** (`build/installer.iss`, bilingüe Español/Inglés) con las vistas clásicas de escritorio (Bienvenida, Licencia MIT, Carpeta destino por usuario sin requerir Admin por defecto, Opciones adicionales limpias, Resumen, Progreso con Cancelar/Rollback automático y Finalización con ejecutar ahora + notas de versión), soporte de instalación silenciosa (`/VERYSILENT`), detección de instancias activas y desinstalación con consulta sobre datos de usuario. Además, incorporar un **gestor integrado de actualizaciones (`src/updater.js`)** que consulta GitHub Releases por HTTPS, valida criptográficamente el instalador contra `SHA256SUMS.txt` antes de actualizar in-place, y automatizar en GitHub Actions la generación de `SHA256SUMS.txt` junto con el paso condicional de firma digital con timestamp listo para **SignPath Foundation**.

## Technical Context

**Language/Version**: JavaScript (Node.js 22 / Electron `^42.11.18`), Inno Setup 6 + Pascal Script (`build/installer.iss`)  
**Primary Dependencies**: `electron` (`^42.11.18`), `electron-builder` (`^26.0.12` para empaquetar `win-unpacked`, Portable, `.dmg` y `.AppImage`), Inno Setup 6 (`ISCC.exe`)  
**Storage**: `%APPDATA%\screenshot-rec\settings.json` (solo preferencias locales de actualización `autoCheckUpdates` / `skippedVersion`; las capturas siguen 100% en memoria)  
**Testing**: `node --check` en todos los módulos JS, compilación del instalador Inno Setup en CI/local, verificación de `SHA256SUMS.txt` y pruebas de instalación interactiva, silenciosa (`/VERYSILENT`), actualización in-place y desinstalación  
**Target Platform**: Windows 10/11 64 bits (`x64`) como objetivo principal del instalador Inno Setup + macOS (`arm64`/`x64`) y Linux (`x86_64`)  
**Project Type**: `desktop-app` open-source con pipeline de distribución verificable  
**Performance Goals**: Arranque con splash ~1.4 s; comprobación de actualizaciones asíncrona no bloqueante (< 300 ms de red); cero impacto en capturas `Alt + S`  
**Constraints**: Cero telemetría ni software de terceros; descargas exclusivamente por HTTPS con validación SHA-256 obligatoria; instalación por usuario sin UAC por defecto (`PrivilegesRequired=lowest` con override); listo para auditoría de SignPath Foundation  
**Scale/Scope**: `build/installer.iss`, `scripts/generate-icon.js` + `scripts/build-inno.ps1`, `src/updater.js`, `src/main.js`, `src/preload.js`, `src/editor.html`, `src/editor.js`, `.github/workflows/release.yml`, `RELEASE_NOTES.md`, `docs/SIGNPATH.md`, `docs/index.html`, `README.md`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Estado de `.specify/memory/constitution.md`**: Plantilla sin restricciones bloqueantes activas.
- **Evaluación Pre-Fase 0 y Post-Fase 1**: **PASS** (no se agregan paquetes npm externos para el actualizador ni para la conversión de `.ico`; se usan módulos nativos `https`, `crypto`, `fs` de Node.js y el compilador oficial Inno Setup 6).

## Project Structure

### Documentation (this feature)

```text
specs/005-desktop-installer-splash/
├── spec.md                              # Especificación actualizada (Inno Setup + Updater + SHA-256 + SignPath)
├── plan.md                              # Este plan de implementación actualizado
├── research.md                          # Fase 0: Justificación Inno Setup vs NSIS/WiX, Restart Manager, Updater y SignPath
├── data-model.md                        # Fase 1: UserSettings, UpdateReleaseManifest y flujo de 8 vistas del instalador
├── quickstart.md                        # Fase 1: Comandos de compilación, instalación silenciosa y prueba de updates
└── contracts/
    └── installer-and-lifecycle.md       # Fase 1: Parámetros CLI del instalador, directivas .iss, IPC y workflow CI
```

### Source Code & Build Files (repository root)

```text
build/
├── entitlements.mac.plist               # Permisos macOS existentes
├── icon.ico                             # Icono multi-resolución Windows generado desde assets/logo.png para Inno Setup
└── installer.iss                        # Script Inno Setup 6 comentado en español (bilingüe ES/EN, licencia, rollback, desinstalación)

scripts/
├── generate-ico.js                      # Generador ligero PNG -> ICO multi-tamaño (16, 32, 48, 256 px) con Node puro
└── build-win-installer.ps1              # Empaqueta win-unpacked + compila installer.iss con ISCC.exe + genera SHA256SUMS.txt

src/
├── main.js                              # Splash, Tray, instancia única, cierre limpio para Restart Manager e integración con updater.js
├── updater.js                           # Nuevo módulo: chequeo HTTPS en GitHub Releases, validación SHA-256 y lanzamiento de actualización
├── preload.js                           # Expone checkForUpdates() a editorWindow
├── splash.html                          # Pantalla de carga con logo y nombre
├── editor.html / editor.js              # Opción "Buscar actualizaciones..." en menú Configuración
├── crop.html / toolbar.html / picker.html
└── theme.css

docs/
├── index.html                           # Web de descarga actualizada con instrucciones SHA-256 y aviso SmartScreen
├── logo.png                             # Logo oficial
└── SIGNPATH.md                          # Guía paso a paso para aplicar y configurar firma gratuita en SignPath Foundation

RELEASE_NOTES.md                         # Notas de versión incluidas dentro del instalador y enlazadas al finalizar
README.md                                # Guía de instalación normal, silenciosa (/VERYSILENT), verificación SHA-256 y SmartScreen
.github/workflows/release.yml            # Build matriz -> Inno Setup -> Firma condicional con timestamp -> SHA256SUMS.txt -> GitHub Release
```

**Structure Decision**: Se separa limpiamente el empaquetado de binarios (`build/installer.iss` y `scripts/`) de la lógica de aplicación (`src/updater.js` + `src/main.js`), permitiendo compilar tanto en desarrollo local como de forma 100% reproducible en GitHub Actions para cumplir los requisitos de SignPath Foundation.

## Implementation Phases (Resumen para `/speckit-tasks`)

1. **Fase 1 — Recursos de Empaquetado e Icono `.ico` (`scripts/generate-ico.js`, `RELEASE_NOTES.md`)**:
   - Crear `scripts/generate-ico.js` (Node.js puro sin dependencias) para producir `build/icon.ico` a partir de `assets/logo.png` (con recorte de margen óptimo y tamaños 16/32/48/256 px para nitidez en instalador, barra de tareas y Panel de Control).
   - Crear `RELEASE_NOTES.md` con el historial oficial de `v1.0.0` que Inno Setup empaquetará y ofrecerá abrir al finalizar la instalación.

2. **Fase 2 — Script Completo de Inno Setup 6 (`build/installer.iss` + `scripts/build-win-installer.ps1` + `package.json`)**:
   - Escribir `build/installer.iss` completamente comentado en español con:
     - Idiomas Español e Inglés, validación Windows 10/11 64 bits (`MinVersion=10.0`, `x64compatible`).
     - Instalación por usuario por defecto (`PrivilegesRequired=lowest` + `PrivilegesRequiredOverridesAllowed=dialog commandline`).
     - Pantallas: Bienvenida, Licencia (`LICENSE`), Carpeta destino con espacio requerido, Tareas adicionales (Escritorio, Menú Inicio, Iniciar con Windows — sin adware), Resumen, Progreso con Cancelar/Rollback automático y `SetupLogging=yes`, y Finalización (`postinstall` ejecutar ahora + ver `RELEASE_NOTES.md`).
     - Detección de instancia activa (`CloseApplications=yes`) y actualización limpia sobre versiones previas (`AppId` fijo).
     - `[Code]` Pascal Script para verificar espacio en disco adicional y preguntar al desinstalar si se conservan o borran las preferencias en `%APPDATA%\screenshot-rec`.
     - Soporte condicional `#ifdef SignToolCmd` con sello de tiempo RFC 3161.
   - Actualizar scripts en `package.json` (`pack:win`, `dist:win`) y `scripts/build-win-installer.ps1`.

3. **Fase 3 — Soporte Integrado de Actualizaciones Seguras (`src/updater.js`, `src/main.js`, `src/preload.js`, `src/editor.html`, `src/editor.js`)**:
   - Implementar `src/updater.js` con lectura/escritura de `%APPDATA%\screenshot-rec\settings.json`, consulta HTTPS a `/releases/latest`, comparación semver, diálogo con notas de versión, descarga en `%TEMP%`, verificación obligatoria contra `SHA256SUMS.txt` y ejecución de `ScreenShot-Setup.exe /SILENT /CLOSEAPPLICATIONS` en Windows.
   - Agregar opción `"Buscar actualizaciones..."` y `"Comprobar actualizaciones al iniciar"` en el menú del System Tray (`src/main.js`) y en el menú `Configuración` del editor (`src/editor.html` / `src/editor.js`).

4. **Fase 4 — Automatización CI/CD con SHA-256 y Firma Condicional (`.github/workflows/release.yml`)**:
   - Actualizar `.github/workflows/release.yml` en dos etapas (`build` por plataforma -> `publish-release`):
     1. En Windows compila desde el código fuente (`electron-builder --win dir portable`), genera `build/icon.ico`, ejecuta Inno Setup 6 (`ISCC.exe`) y ejecuta el paso condicional de firma con `signtool.exe` + timestamp `http://timestamp.digicert.com` (más bloque listo para SignPath).
     2. En `publish-release` reúne los instaladores de Windows, macOS y Linux, calcula `SHA256SUMS.txt` y publica todo en GitHub Releases con descripción Markdown enriquecida.

5. **Fase 5 — Documentación de Usuario y SignPath Foundation (`README.md`, `docs/SIGNPATH.md`, `docs/index.html`)**:
   - Documentar en `README.md` y `docs/index.html`: pasos de instalación, instalación silenciosa (`/VERYSILENT`), verificación de hash SHA-256 y advertencia transparente sobre Windows SmartScreen mientras no esté firmado.
   - Crear `docs/SIGNPATH.md` con instrucciones concretas para postular el proyecto open-source a **SignPath Foundation** y conectar el workflow.

## Suposiciones y Decisiones Previas (para confirmar antes de implementar)

1. **Sin dependencias externas de runtime en Windows**: Al ser una aplicación Electron autocontenida, no requiere `.NET` ni `Visual C++ Redistributable`, por lo que el instalador verifica Windows 10/11 x64 y espacio en disco sin instalar runtimes de terceros.
2. **Pantalla de Componentes omitida intencionalmente**: Tal como indica tu especificación (*"Componentes (solo si aplica)"*), ScreenShot es una única aplicación ligera sin módulos opcionales separables, por lo que se pasa directo de Carpeta de Destino a Tareas Adicionales (accesos directos e inicio automático).
3. **Actualizaciones sin certificado inicial**: El actualizador verifica estrictamente el hash `SHA-256` contra `SHA256SUMS.txt` descargado por HTTPS desde GitHub Releases; cuando tengas activo SignPath, además tendrá firma Authenticode sin cambiar el flujo.

## Complexity Tracking

Sin violaciones de constitución ni dependencias de terceros innecesarias.
