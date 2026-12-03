# Data Model: Ciclo de Vida de Captura y Puente IPC (`004-fix-preload-crop`)

## 1. `PreloadContext` (Exposición en `window.electronAPI`)

| Campo / Método | Tipo | Origen | Regla de Validación |
|----------------|------|--------|---------------------|
| `platform` | `string` | `process.platform` | `'win32' \| 'darwin' \| 'linux'` |
| `version` | `string` | `process.argv` (`--app-version=X.Y.Z`) | Semver no vacío (`fallback: '1.0.0'`); prohibido usar `require('../package.json')` |
| `onCropInit` | `(cb: (dataUrl: string) => void) => void` | `ipcRenderer.on('crop-init')` | `dataUrl` debe comenzar con `data:image/png;base64,` |
| `notifyCropReady` | `() => void` | `ipcRenderer.send('crop-ready')` | Emitido tras pintar `#bg-canvas` en `requestAnimationFrame` |
| `cancelCrop` | `() => void` | `ipcRenderer.send('crop-cancel')` | Cierra `cropWindow` de forma idempotente |

## 2. Máquina de Estados de `cropWindow`

```text
[IDLE]
  │ (Alt+S / trigger-capture)
  ▼
[CAPTURING_SCREEN] ──(thumbnail vacío / error)──► [IDLE] (restaura toolbarWindow)
  │ (dataUrl válido)
  ▼
[LOADING_DOM] (BrowserWindow creada con show: false, preload sandboxed cargado)
  │ ('did-finish-load' -> envía 'crop-init' con dataUrl)
  ▼
[DECODING_IMAGE] (crop.html decodifica Image y dibuja #bg-canvas)
  │ ('crop-ready' IPC recibido o timeout fallback 350ms)
  ▼
[ACTIVE_SELECT] (cropWindow.show() + focus(); usuario arrastra área)
  ├──► (Escape en before-input-event o selección < 12x12px) ──► [CLOSED / IDLE]
  ▼ (mouseup >= 12x12px)
[ACTIVE_ANNOTATE] (muestra #floating-toolbar para anotaciones vectoriales)
  ├──► (Ctrl+C / Copiar o Ctrl+S / Guardar exitoso) ──► [CLOSED / IDLE]
  └──► (Escape fuera de #inline-text / botón Cerrar) ──► [CLOSED / IDLE]
```
