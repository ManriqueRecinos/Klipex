# Phase 0 Research: Corrección de Preload Sandboxed y Renderizado de `cropWindow`

## R1. Carga de `package.json` en `preload.js` bajo Electron 42 (`sandbox: true`)

- **Decision**: Eliminar `const { version } = require('../package.json')` de `src/preload.js` y pasar la versión desde `src/main.js` usando `webPreferences.additionalArguments: [`--app-version=${app.getVersion()}`]`, leyéndola en `preload.js` desde `process.argv`.
- **Rationale**: Desde Electron 20 (y vigente en Electron 42.11.18), todos los renderers tienen `sandbox: true` por defecto. En un preload sandboxed no existe acceso al sistema de archivos ni resolución de rutas relativas (`../package.json`), lo que provoca una excepción fatal antes de `contextBridge.exposeInMainWorld('electronAPI', ...)` y deja `window.electronAPI === undefined` en todas las ventanas. `additionalArguments` mantiene el sandbox intacto (`sandbox: true` + `contextIsolation: true` + `nodeIntegration: false`) sin abrir brechas de seguridad ni requerir llamadas IPC asíncronas para leer `electronAPI.version`.
- **Alternatives considered**:
  - Desactivar el sandbox (`sandbox: false` en cada `BrowserWindow`): Rechazado porque reduce la postura de seguridad de Electron sin necesidad.
  - Usar `ipcRenderer.sendSync('get-version')`: Rechazado porque bloquea el hilo del renderer durante la carga inicial; `additionalArguments` es síncrono, nativo y cero costo IPC.

## R2. Sincronización de visibilidad de `cropWindow` y prevención de pantalla negra en Windows

- **Decision**: Configurar `cropWindow` como ventana sin bordes opaca (`transparent: false`, `backgroundColor: '#081f2b'`, `show: false`), enviar `crop-init` tras `did-finish-load`, pintar `img` en `#bg-canvas` dentro de `crop.html`, emitir `ipcRenderer.send('crop-ready')` dentro de `img.onload` (tras `requestAnimationFrame`), y ejecutar `cropWindow.show()` + `cropWindow.focus()` en `main.js` al recibir `crop-ready` (con fallback `setTimeout` de 350 ms por seguridad).
- **Rationale**:
  1. En Windows, las ventanas `transparent: true` de tamaño completo (`enableLargerThanScreen: true` + `screen-saver`) sufren problemas de click-through en regiones con alpha cercano a 0 y errores con DirectComposition. Como `#bg-canvas` contiene la captura exacta de toda la pantalla, la ventana no necesita transparencia real de sistema operativo.
  2. La pantalla negra ocurría por dos motivos combinados: `preload.js` crasheaba (nunca pintaba `#bg-canvas`) y `cropWindow.show()` se llamaba antes de que `Image.onload` decodificara el PNG base64 de alta resolución. Esperar `crop-ready` garantiza que el primer frame visible ya tiene la captura dibujada.
- **Alternatives considered**:
  - Mantener `transparent: true` con `rgba(8, 31, 43, 0.02)`: Rechazado porque en ciertos drivers de GPU en Windows genera `GetGpuDriverOverlayInfo` warnings o pérdida de eventos de puntero, y degrada cuando la aceleración por hardware no está disponible.

## R3. Aceleración por hardware (`app.disableHardwareAcceleration()`)

- **Decision**: Eliminar `app.disableHardwareAcceleration()` de `src/main.js`.
- **Rationale**: Se había añadido en el commit `fdbbd66` intentando mitigar la pantalla negra que en realidad era causada por el crash de `preload.js` (`abf7a84`). Deshabilitar la aceleración por hardware en Windows impide que `toolbarWindow` (`transparent: true`) componga canal alfa limpio en ciertos entornos y ralentiza el trazado vectorial y el filtro `blur` sobre canvas 2D de monitores FullHD/4K.
- **Alternatives considered**:
  - Conservar `app.disableHardwareAcceleration()`: Rechazado porque penaliza el renderizado del editor vectorial y ya no es necesario al corregir `preload.js` y el ciclo `crop-ready`.

## R4. Resiliencia ante bloqueos en ventana `screen-saver` (`Escape` seguro)

- **Decision**: Registrar un atajo local en el proceso principal sobre `cropWindow.webContents.on('before-input-event', ...)` para cerrar `cropWindow` cuando se presione `Escape`, además del listener DOM `keydown` en `crop.html`.
- **Rationale**: Como `cropWindow` usa `setAlwaysOnTop(true, 'screen-saver')`, cualquier excepción inesperada en el renderer impediría cerrarla desde el DOM y cubriría incluso el Administrador de tareas en configuraciones de un solo monitor. Interceptar `Escape` en `before-input-event` desde `main.js` garantiza que el usuario **siempre** pueda cerrar `cropWindow` a nivel de proceso principal aunque el JS del renderer fallara.
- **Alternatives considered**:
  - Depender únicamente de `window.addEventListener('keydown')` en `crop.html`: Rechazado porque ya demostró dejar la pantalla bloqueada si ocurre un error en el renderer.
