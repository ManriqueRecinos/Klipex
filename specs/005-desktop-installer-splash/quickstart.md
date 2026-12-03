# Quickstart & Validación: Instalador Inno Setup y Actualizador (`005-desktop-installer-splash`)

## Prerrequisitos Locales (Windows 10/11 x64)
- Node.js 18+ y `pnpm` 9+
- **Inno Setup 6** instalado localmente (`C:\Program Files (x86)\Inno Setup 6\ISCC.exe` o disponible con `winget install JRSoftware.InnoSetup`) — *en GitHub Actions ya viene preinstalado*.

## 1. Compilar la Aplicación y el Instalador Inno Setup

```powershell
# 1. Generar directorio desempaquetado dist\win-unpacked y portable
pnpm run build:win:setup

# (Internamente ejecuta electron-builder --win dir portable e invoca ISCC.exe build\installer.iss)
```

Archivos resultantes en `dist/`:
- `dist/ScreenShot-Setup.exe` (Instalador Inno Setup bilingüe ES/EN con asistente completo)
- `dist/ScreenShot-Portable.exe` (Versión portable)
- `dist/SHA256SUMS.txt` (Hashes SHA-256 generados)

## 2. Probar Instalación Normal, Actualización, Modo Silencioso y Desinstalación

```powershell
# A. Instalación interactiva con todas las pantallas del asistente:
.\dist\ScreenShot-Setup.exe

# B. Instalación 100% silenciosa en carpeta personalizada con log:
.\dist\ScreenShot-Setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /DIR="$env:LOCALAPPDATA\Programs\ScreenShot" /LOG="$env:TEMP\screenshot-setup.log"

# C. Verificar hash SHA-256 en PowerShell:
Get-FileHash .\dist\ScreenShot-Setup.exe -Algorithm SHA256
```

## 3. Probar el Sistema de Actualizaciones

1. Iniciar la app (`pnpm start` o instalada).
2. Hacer clic derecho en el icono del System Tray -> **`Buscar actualizaciones...`** (o en el Editor: **`Configuración → Buscar actualizaciones...`**).
3. Verificar que consulta HTTPS contra GitHub Releases e informa que `v1.0.0` está actualizada (o simula una versión local `0.9.0` en `package.json` para probar la descarga de `ScreenShot-Setup.exe`, verificación de `SHA256SUMS.txt` y actualización automática in-place).
