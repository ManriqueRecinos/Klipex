# Research: decisiones de la migración a Tauri

## R1. ¿Por qué Tauri y no seguir con Electron?
- **Decisión**: Tauri 2.
- **Motivo**: instalador ~27 veces más pequeño, menos memoria, proceso principal en Rust sin Node y permisos por ventana (capabilities).
- **Alternativas**: Electron con Fuses y asar (ya aplicado; no reduce el tamaño); Neutralino o Wails (ecosistema menor, sin NSIS ni updater maduros).

## R2. Reutilizar las vistas sin reescribirlas
- **Decisión**: `bridge.js` se inyecta como initialization script y expone `window.electronAPI` con los mismos métodos y canales.
- **Motivo**: cero cambios de interfaz y riesgo mínimo. El nombre `electronAPI` se conserva por compatibilidad interna.

## R3. CSP
- **Decisión**: `tauri-prepare.js` quita la `<meta>` CSP de cada vista al copiarla a `tauri-dist/`; la CSP la aplica Tauri desde `tauri.conf.json`.
- **Motivo**: dos políticas a la vez bloquean el IPC de Tauri. Las vistas en `src/` conservan su CSP como documentación y para los tests.

## R4. Grabación de video
- **Problema**: WebView2 no tiene `chromeMediaSourceId`; `getDisplayMedia` obliga a usar el selector del sistema.
- **Decisión**: `windows-capture` 2 (Windows Graphics Capture + Media Foundation H.264/MP4).
  - Recorte y escalado en CPU.
  - Un hilo de ritmo repite el último fotograma, porque WGC solo entrega fotogramas cuando cambia la pantalla.
  - La pausa se descuenta de las marcas de tiempo.
- **Audio**: `wasapi` 0.28 en loopback del dispositivo de salida.
  - Formato: 48 kHz, 16 bits, estéreo.
  - Se rellena con silencio, porque WASAPI no entrega paquetes cuando no suena nada.

## R5. Ventanas sin marco en Windows
- **Problema**: Windows impone un ancho mínimo (~136 px lógicos), y `window.close()` en WebView2 deja la ventana nativa en blanco.
- **Decisión**:
  - `min_inner_size` / `max_inner_size` en las ventanas de tamaño fijo.
  - `window.close` redefinido en el puente para enviar `window:close`.
  - La barra se mueve primero al monitor principal y después se ajusta en píxeles físicos.

## R6. Actualización delta
- **Decisión**: bsdiff (`qbsdiff`) sobre `klipex.exe`. El frontend va embebido en el exe, así que el exe es toda la app.
- **Generación**: la CI descarga `Klipex-Portable.exe` de la release anterior y ejecuta `cargo run --example make_delta`. `delta-base.js` guarda la versión base y su SHA-256.
- **Hallazgo**: el bundler de Tauri escribe el tipo de paquete en el exe (`__TAURI_BUNDLE_TYPE_VAR_UNK` en el portable, `…_NSS` en el instalado). El binario además contiene un literal con el mismo prefijo.
  - `as_portable` prueba cada aparición hasta que el SHA-256 coincide con la base firmada.
  - `set_bundle_type` restaura la marca solo donde el exe nuevo dice `UNK`.
- **Medido**: parche de 279 bytes entre dos builds que solo cambian la versión. El exe completo pesa 8 MB.
- **Alternativa descartada**: el plugin oficial `tauri-plugin-updater`. Solo instala el paquete completo y usa su propio formato de firma (minisign), lo que obligaría a una segunda clave.

## R7. Sustituir el exe en ejecución
- **Decisión**: un script de PowerShell, lanzado con `DETACHED_PROCESS | CREATE_NO_WINDOW`, que:
  1. espera a que termine el PID de Klipex;
  2. copia el exe nuevo con reintentos;
  3. actualiza `DisplayVersion` en `HKCU\…\Uninstall` si la versión es la instalada;
  4. reabre Klipex.
- **Nota de prueba**: si se lanza desde `cargo test`, el sistema mata el proceso hijo junto con el test. En la app real lo lanza `klipex.exe`; el script se validó ejecutándolo desacoplado.

## R8. Estructura del repositorio
- **Decisión**:
  - `src-tauri/` sigue la convención de Tauri (el CLI la busca).
  - Al desaparecer `src/main`, `src/renderer` pasa a ser `src/`, con el logo en `src/assets`. Así las vistas lo referencian igual en el repositorio y dentro de la app.
- **Rust**: tres capas (`app`, `features`, `core`) y un `prelude` para las importaciones comunes.
