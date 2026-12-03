# Contratos de Instalador, Splash Screen y Sitio Web (`005-desktop-installer-splash`)

## 1. Contrato de Configuración `electron-builder` (`package.json`)

```json
{
  "build": {
    "appId": "com.manriquerecinos.screenshot",
    "productName": "ScreenShot",
    "icon": "assets/logo.png",
    "files": [
      "src/**/*",
      "assets/**/*",
      "package.json"
    ],
    "win": {
      "icon": "assets/logo.png",
      "target": ["nsis", "portable"]
    },
    "nsis": {
      "oneClick": false,
      "perMachine": false,
      "allowToChangeInstallationDirectory": true,
      "createDesktopShortcut": true,
      "createStartMenuShortcut": true,
      "shortcutName": "ScreenShot",
      "runAfterFinish": true,
      "artifactName": "ScreenShot-Setup.${ext}"
    },
    "portable": {
      "artifactName": "ScreenShot-Portable.${ext}"
    },
    "linux": {
      "icon": "assets/logo.png",
      "artifactName": "ScreenShot-Linux-${arch}.${ext}",
      "target": ["AppImage"]
    },
    "mac": {
      "icon": "assets/logo.png",
      "artifactName": "ScreenShot-macOS-${arch}.${ext}"
    }
  }
}
```

## 2. Contrato Visual y Funcional de `src/splash.html`

- **Dimensiones de ventana**: `380 × 260 px`, `frame: false`, `resizable: false`, `movable: false`, `center: true`, `alwaysOnTop: true`, `skipTaskbar: true`, `backgroundColor: '#081f2b'`.
- **Elementos obligatorios**:
  - Imagen `../assets/logo.png` (`72 × 72 px`).
  - Nombre de aplicación: `ScreenShot`.
  - Subtítulo / versión dinámica leída de `window.electronAPI.version` (`v1.0.0`) y estado `"Iniciando entorno de captura..."`.
  - Barra de progreso animada usando variables CSS de `src/theme.css`.

## 3. Contrato de Menú Contextual en Segundo Plano (`Tray`)

- `Mostrar barra flotante` -> muestra y enfoca `toolbarWindow`.
- `Capturar recorte (Alt+S)` -> ejecuta `startRegionCapture()`.
- `Capturar pantalla (Ctrl+Shift+S)` -> ejecuta `startFullScreenCapture()`.
- *(Separador)*
- `Iniciar con el sistema` (`type: 'checkbox'`, visible en `win32` y `darwin`, habilitado cuando `app.isPackaged === true`): alterna `app.setLoginItemSettings({ openAtLogin: item.checked, args: ['--hidden'] })`.
- *(Separador)*
- `Salir` -> ejecuta `app.quit()`.

## 4. Contrato de Landing Page de Descarga (`docs/index.html`)

- Servida estáticamente desde `docs/` mediante `.github/workflows/pages.yml` en GitHub Pages (`https://manriquerecinos.github.io/ScreenShot/`).
- Detecta sistema operativo del navegador (`Win`, `Mac`, `Linux`) y actualiza el botón primario CTA al binario correspondiente bajo `https://github.com/ManriqueRecinos/ScreenShot/releases/latest/download/...`.
- Incluye tabla/tarjetas con todos los instaladores disponibles y guía rápida de atajos.
