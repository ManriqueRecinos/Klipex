# Research: Grabación de Video en Electron

1. **Formato nativo WebM (`VP9` / `VP8`)**: `MediaRecorder` en Chromium soporta `video/webm;codecs=vp9` de forma nativa sin aumentar el tamaño del instalador ni requerir FFmpeg.
2. **Ventana dedicada oculta (`recorder.html`)**: Ejecutar `getUserMedia` + `MediaRecorder` en una `BrowserWindow` oculta evita bloquear la UI de `toolbar.html` y permite grabar incluso si la barra se minimiza.
3. **Mapeo de calidad**:
   - Resolución: `720p` (`1280x720`), `1080p` (`1920x1080`), `native` (tamaño del display).
   - FPS: `15`, `30`, `60`.
   - Bitrate: `low` (`1_500_000`), `medium` (`4_000_000`), `high` (`8_000_000`).
