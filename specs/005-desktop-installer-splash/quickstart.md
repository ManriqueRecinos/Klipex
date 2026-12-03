# Quickstart & Validación: `005-desktop-installer-splash`

## Prerrequisitos
- Node.js 18+ y `pnpm` 9+
- Sin instancias previas activas (`taskkill /F /IM electron.exe 2>$null ; taskkill /F /IM ScreenShot.exe 2>$null`)

## 1. Validar Splash Screen e Instancia Única en Desarrollo

```powershell
# Iniciar primera instancia: debe mostrar Splash Screen con logo y nombre (~1.4 s) y luego abrir la barra flotante
pnpm start
```

Mientras sigue abierta, en una **segunda terminal** ejecutar:

```powershell
# Segunda instancia: debe cerrarse de inmediato sin errores de caché y traer al frente la barra flotante existente
pnpm start
```

También probar el modo silencioso de auto-arranque:

```powershell
taskkill /F /IM electron.exe 2>$null
npx electron . --hidden
# Debe quedar corriendo únicamente en el System Tray sin abrir splash ni barra flotante, respondiendo a Alt + S
```

## 2. Generar y Probar el Instalador Real en Windows

```powershell
pnpm dist:win
```

Verificar que en `dist/` se generen:
- `dist/ScreenShot-Setup.exe` (Instalador con asistente NSIS e ícono oficial)
- `dist/ScreenShot-Portable.exe` (Ejecutable autónomo)

Al abrir `dist/ScreenShot-Setup.exe`:
1. Muestra el asistente de instalación de **ScreenShot** permitiendo elegir carpeta.
2. Crea acceso directo en Escritorio y Menú Inicio con el logo oficial.
3. Al finalizar e iniciar **ScreenShot**, muestra la pantalla de carga con el logo y deja la aplicación corriendo en segundo plano en el System Tray (con la opción `Iniciar con el sistema` habilitada).

## 3. Validar Sitio Web de Descarga Localmente

Abrir `docs/index.html` en cualquier navegador (o publicar a `main` para que `.github/workflows/pages.yml` lo despliegue en GitHub Pages) y comprobar que el botón principal apunta a `ScreenShot-Setup.exe` en Windows y ofrece descargas alternativas para macOS y Linux.
