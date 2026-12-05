# Migración experimental a Tauri 2

Rama: `feat/tauri-migration`. Es una prueba de viabilidad: no se ha fusionado en `dev` ni en `main` y no se ha publicado ninguna release.

## Resumen

| | Electron (1.0.x actual) | Tauri 2 (esta rama) |
|---|---|---|
| Instalador | ~95 MB (Inno Setup) | **2,09 MB** (NSIS, `Klipex_1.0.0_x64-setup.exe`) |
| App instalada | **319 MB** (`C:\Klipex`) | **~5,5 MB** (`klipex.exe` de 5,36 MB más el desinstalador) |
| RAM en reposo (barra + bandeja) | ~518 MB (5 procesos `Klipex.exe`) | ~32–48 MB el host, más los procesos de WebView2 (~350 MB con DevTools en debug, menos en release) |
| Arranque (hasta que hay un webview vivo) | — | ~1,35 s en frío |

La app instalada ocupa unas **58 veces menos**, muy por debajo de la meta de 15–30 MB. Tauri usa el WebView2 que ya trae Windows 10/11. Si falta, el instalador descarga el *bootstrapper* (`webviewInstallMode: downloadBootstrapper`).

## Arquitectura

```
src/renderer/*         vistas sin cambios (HTML/JS/CSS)
scripts/tauri-prepare.js
  → tauri-dist/        copia de las vistas sin la <meta> CSP
                       (la CSP la pone Tauri) y sin las vistas de video
  → src-tauri/gen/tray-i18n.json   claves tray.* de los catálogos
src-tauri/bridge.js    window.electronAPI sobre el IPC de Tauri, misma interfaz
                       que src/preload/index.js; se inyecta como initialization_script
src-tauri/src/lib.rs   ventanas, bandeja, atajos, router IPC (ipc_send / ipc_invoke)
src-tauri/src/store.rs ajustes (port de settingsSchema) y cola persistente
src-tauri/src/native.rs captura (xcap), portapapeles (arboard), OCR de Windows
```

- **Puente**: las vistas siguen llamando a `window.electronAPI.*`. Cada `send` o `invoke` va a uno de dos comandos Rust con el **mismo nombre de canal** que `src/main/ipc/channels.js`.
- **Mensajes pendientes**: Electron esperaba a `did-finish-load` antes de enviar a una vista. Aquí Rust deja el mensaje en una cola por ventana y canal, y la vista lo recoge (`__pull`) al empezar a escuchar.
- **Arrastre de ventanas**: `-webkit-app-region: drag` no funciona con Tauri. El puente lo emula con `startDragging`.

## Qué funciona

Todo compila. Los tests de Rust (`cargo test`) pasan y `cargo tauri build` genera el instalador.

1. **Barra flotante**: transparente, siempre encima y fuera de la barra de tareas. Se coloca a la derecha del área de trabajo. Minimizar y Salir funcionan, y se puede arrastrar.
2. **Splash** de 1,4 s y **una sola instancia**: al abrir otra, se muestra la barra.
3. **Bandeja**: menú traducido a es/en/pt/de con los textos de los catálogos. Clic izquierdo muestra u oculta la barra. Se puede activar la búsqueda automática de actualizaciones.
4. **Atajos globales** (`tauri-plugin-global-shortcut`): se registran según los ajustes. Se pausan mientras la vista de ajustes edita un atajo y se reaplican al cerrarla. Se revierte un cambio de atajo que el sistema rechaza.
5. **Captura de zona**: oculta la barra, captura el monitor bajo el cursor a resolución nativa (JPEG 95, igual que Electron) y abre la vista de recorte.
6. **Captura a pantalla completa**: con un monitor va directa al editor. Con varios abre el selector con miniaturas.
7. **Editor**: abrir, minimizar, maximizar y cerrar. Copiar imagen y texto al portapapeles. Guardar PNG con el diálogo nativo, en `Imágenes\Klipex` por defecto.
8. **OCR de Windows**: el mismo script de PowerShell, sin ventana, en un directorio temporal propio. `normalizeOcrOutput` está portado y probado.
9. **Configuración e idiomas**: `settings.json` con escritura atómica y saneado completo (port de `sanitizeSettings`). Los cambios llegan a todas las vistas con `settings:updated`.
10. **Cola persistente**: `queue-cache/queue.json` más un `<id>.png` por captura, con un máximo de 30. Los ids se validan y las rutas quedan confinadas al directorio. Se borran las imágenes huérfanas.

## Video y actualizaciones (añadido después)

- **Grabación nativa** (`src-tauri/src/video.rs`): Windows.Graphics.Capture + Media Foundation con el crate `windows-capture`. Pantalla completa (con selector si hay varios monitores) o zona, H.264/MP4, límite de resolución, fps y bitrate de los ajustes. F9 inicia (cuenta regresiva de 3 s), F10 pausa sin dejar huecos, F11 detiene, Esc cancela. Windows solo entrega fotogramas cuando algo cambia en pantalla, así que un hilo repite el último fotograma para mantener el ritmo. La barra de grabación, la cuenta regresiva y el marco de zona se excluyen del video.
- **Sin audio todavía**: la grabación sale sin sonido aunque el ajuste diga "sistema" (faltaría capturar el audio con WASAPI en modo loopback).
- **Protocolo `klipex-media`**: en WebView2 se sirve como `http://klipex-media.localhost/video/<id>`, confinado a `video-cache`, con Range (para saltar en el video) y CORS (para que el editor pueda dibujarlo en canvas y exportarlo).
- **Vista previa y editor de video**: las mismas vistas de Electron. La exportación del editor viaja como cuerpo binario al comando `video_export`, sin JSON.
- **Actualizador** (`src-tauri/src/update.rs`): el mismo esquema que Electron, con la misma clave Ed25519 y el mismo secreto. Usa sus propios assets (`latest-tauri.json`, `.sig` y `Klipex-Tauri-Setup.exe`) para no mezclarse con el instalador de Electron. Al instalar, un script espera a que Klipex se cierre, ejecuta el NSIS con `/S` y vuelve a abrir la app. Solo se instala solo en compilación release; en `cargo tauri dev` ofrece la descarga manual.
- **CI**: el job `build-tauri` de `release.yml` genera `Klipex-Tauri-Setup.exe` y lo firma con `sign-manifest.js --tauri`. La versión se toma de `package.json`.

## Qué falta (documentado y sin hacer)

- **Reporte de bugs** (`bug:submit`): devuelve `not-migrated`.
- **Validación completa de atajos**: Rust detecta accesos rápidos duplicados entre los globales y fallos de registro, pero no aplica las reglas de `shared/shortcuts.js` (reservados, tipos de herramienta).
- **Iniciar con el sistema**: falta `tauri-plugin-autostart`.
- **macOS**: no probado. El OCR solo funciona en Windows, igual que antes.
- **Nombre de archivo al guardar**: usa la hora UTC, no la local.
- **Prueba manual con interfaz**: no se pudo hacer en esta sesión. Al arrancar sí se crean las ventanas y los procesos de WebView2. Los atajos no se registraron porque el Klipex de Electron instalado estaba abierto y los tenía ocupados, que es lo esperado. Antes de seguir hay que probar a mano la captura, el editor, la cola y los ajustes.

## Seguridad

- **CSP**: la define `tauri.conf.json` con los mismos valores que antes. Solo se añade `connect-src ipc: http://ipc.localhost` para el IPC de Tauri. `dangerousDisableAssetCspModification: ["style-src"]` evita que el nonce de Tauri anule el `'unsafe-inline'` de estilos que usan las vistas.
- **Capacidades mínimas** (`capabilities/default.json`): solo escuchar y dejar de escuchar eventos y arrastrar ventanas. No hay acceso a `fs`, `shell` ni `http` desde JS. Todo pasa por los dos comandos propios.
- **Router IPC**: valida cada argumento (data URL PNG, ids de cola, pestañas de ajustes, booleanos) y restringe por ventana de origen igual que `IpcRouter`: `crop-*` solo desde `crop`, `settings:update` solo desde `settings`, OCR solo desde `crop` o `editor`.
- **Rutas confinadas**: la cola solo escribe `<id>.png` con ids que cumplen `^[A-Za-z0-9-]{1,64}$` dentro de `queue-cache`. El guardado solo escribe donde elige el usuario en el diálogo nativo.

## Rendimiento

- **Tamaño**: ver la tabla del resumen.
- **Memoria**: el host Rust pesa 32–48 MB, frente a un proceso principal de Electron con Node de ~110 MB. Los renderers de WebView2 cuestan parecido a los de Chromium.
- **Captura**: `xcap` captura directamente con GDI/DXGI, sin pasar por `desktopCapturer`. La parte más lenta es codificar la imagen a JPEG o PNG y pasarla en base64 por el IPC. Si hiciera falta, se podría servir la imagen con un protocolo propio en vez de un data URL.

## Compilar

Requisitos: Rust y WebView2. En esta máquina se usó la cadena `stable-x86_64-pc-windows-gnu` con WinLibs/MinGW (para `dlltool`), porque no hay Visual Studio Build Tools. Con MSVC también funciona y es lo recomendado para CI.

```
cargo install tauri-cli --version "^2" --locked
cd src-tauri
cargo tauri build      # → target/release/bundle/nsis/Klipex_1.0.0_x64-setup.exe
cargo test
```

Nota: el crate es solo `rlib`. Con la cadena GNU, `cdylib` falla con "export ordinal too large".

## Recomendación

**Sí conviene migrar, pero por fases, y el video decide el calendario.**

La parte de imágenes (barra, captura, editor, OCR, cola y ajustes) se ha portado con **cero cambios en las vistas** y unas 900 líneas de Rust. Además, el tamaño baja de 319 MB a ~5,5 MB. Con eso solo, la migración vale la pena.

El riesgo está en la grabación de video y el actualizador, que hay que rehacer. La vía recomendada para el video es Windows.Graphics.Capture desde Rust.

Plan propuesto:

1. Probar a mano esta rama y portar el actualizador (`tauri-plugin-updater` con claves nuevas).
2. Implementar el video nativo.
3. Publicar una beta en Tauri en paralelo a Electron.
4. Retirar Electron cuando el video tenga paridad.
