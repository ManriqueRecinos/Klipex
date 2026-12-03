# Contratos IPC y Argumentos de Proceso (`004-fix-preload-crop`)

## 1. Argumentos de Lanzamiento del Renderer (`webPreferences.additionalArguments`)

Aplicado mediante una función helper `createWebPreferences()` en `src/main.js` para todas las ventanas (`toolbarWindow`, `cropWindow`, `editorWindow`, `pickerWindow`):

```js
{
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  additionalArguments: [`--app-version=${app.getVersion()}`]
}
```

## 2. Canales IPC entre Main (`src/main.js`) y Renderer (`src/preload.js`)

| Canal | Dirección | Tipo | Payload | Comportamiento Esperado |
|-------|-----------|------|---------|-------------------------|
| `trigger-capture` | Renderer -> Main | `send` | `void` | Inicia `startRegionCapture()`. |
| `crop-init` | Main -> Renderer | `send` | `dataUrl: string` | Envía captura PNG de la pantalla bajo el cursor tras `did-finish-load`. |
| `crop-ready` | Renderer -> Main | `send` | `void` | Confirma que `#bg-canvas` pintó la captura; `main.js` ejecuta `cropWindow.show()` y `cropWindow.focus()`. |
| `crop-cancel` | Renderer -> Main | `send` | `void` | Cierra `cropWindow` si existe y no está destruida. |
| `crop-complete` | Renderer -> Main | `send` | `dataUrl: string` | Cierra `cropWindow` y abre `editorWindow` con el recorte. |
| `copy-image` | Renderer -> Main | `invoke` | `dataUrl: string` | Copia imagen al portapapeles y retorna `{ ok: boolean, error?: string }`. |
| `save-image` | Renderer -> Main | `invoke` | `dataUrl: string` | Abre diálogo de guardado PNG y retorna `{ ok: boolean, filePath?: string, canceled?: boolean }`. |

## 3. Contrato de Seguridad Anti-Bloqueo (`before-input-event` en `cropWindow`)

- Si `input.type === 'keyDown'` y `input.key === 'Escape'`:
  - Cuando el foco no esté en un campo de texto editable (o si se pulsa `Escape` por segunda vez / ventana sin inicializar), `main.js` permite salida segura o atiende `crop-cancel`, y si `window.electronAPI` fallase por cualquier causa futura, un `Shift+Escape` / `Alt+F4` / `Escape` directo evita que la capa `screen-saver` bloquee el escritorio.
