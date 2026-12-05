# Contrato: IPC entre vistas y Rust

Las vistas usan `window.electronAPI` (`src-tauri/bridge.js`). El puente traduce cada método a:

- `ipc_send(channel, args)`: no devuelve respuesta.
- `ipc_invoke(channel, args)`: devuelve JSON o un error de texto.
- `video_export`: el cuerpo es el video en binario y la cabecera `x-klipex-ext` indica `mp4` o `webm`.

Rust → vistas: eventos de Tauri con el mismo nombre de canal. Si la vista aún no ha cargado, el mensaje se guarda y ella lo recoge con `__pull`.

Las ventanas con permiso de escuchar eventos se definen en `src-tauri/capabilities/default.json`: `toolbar`, `splash`, `editor`, `crop`, `picker`, `settings`, `queue`, `recIndicator`, `countdown`, `videoRegion`, `videoPreview`, `videoEditor-*` y `update`.

## `ipc_send`
| Canal | Origen permitido | Acción |
| :--- | :--- | :--- |
| `trigger-capture`, `trigger-fullscreen` | cualquiera | captura de zona / pantalla completa |
| `minimize-toolbar`, `quit-app`, `window:close` | cualquiera | ocultar barra, salir, cerrar la ventana que llama |
| `check-updates` | cualquiera | búsqueda manual de actualizaciones |
| `close-editor`, `editor-minimize`, `editor-maximize` | `editor` | control de la ventana del editor |
| `editor:open` | cualquiera | editor con la última captura |
| `crop-ready`, `crop-cancel`, `crop-complete` | `crop` | ciclo del recorte |
| `picker-cancel`, `picker-select` | `picker` | selector de monitor |
| `queue-add`, `queue-remove`, `queue-clear`, `queue:open` | — | cola de capturas |
| `settings:open`, `settings:pause-shortcuts` | — | ajustes |
| `video:start-screen`, `video:start-region`, `video:begin-now`, `video:pause`, `video:stop` | — | grabación |
| `video:region-selected`, `video:region-cancel` | `videoRegion` | zona a grabar |
| `video:open-editor` | — | editor de video |
| `update:ready`, `update:action` | `update` | ventana de actualización (`install`, `retry`, `recheck`, `cancel`, `skip`, `later`, `close`, `github`) |

## `ipc_invoke`
| Canal | Devuelve |
| :--- | :--- |
| `__pull` | mensajes pendientes de la vista |
| `copy-image`, `clipboard:write-text`, `save-image` | `{ ok }` / `{ ok, filePath }`; la imagen debe ser un data URL PNG |
| `ocr:extract` (`crop`, `editor`) | `{ ok, lines, text }` |
| `settings:get`, `settings:defaults`, `settings:update` | ajustes públicos |
| `queue:list`, `queue:remove`, `queue:edit` | cola |
| `bug:submit` | `{ ok, folder }`: título ≤ 120, descripción ≤ 5000, correo opcional, ≤ 5 PNG |
| `video:save-final`, `video:discard` | guardar o borrar un video por id opaco |

## Protocolo `klipex-media`
- URL: `http://klipex-media.localhost/video/<id>` en Windows y `klipex-media://localhost/video/<id>` en el resto.
- Solo ids `klipex-*.mp4` dentro de `video-cache`, nunca rutas.
- Soporta `Range` (206/416) y `Access-Control-Allow-Origin: *`, para que el canvas del editor no quede contaminado al exportar.
