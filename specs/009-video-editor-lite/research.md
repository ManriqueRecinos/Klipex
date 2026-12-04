# Research: Editor de Video Lite

1. **Sincronización `<video>` + `<canvas>`**: Un loop `requestAnimationFrame` lee `video.currentTime` y dibuja en el `<canvas>` solo las anotaciones donde `currentTime >= startTime && currentTime <= endTime`.
2. **Exportación sin FFmpeg**: Reproducir el `<video>` desde `0` hasta `duration` dibujando cuadro a cuadro en un `<canvas>` oculto y grabando `canvas.captureStream(fps)` + audio del `<video>` con `MediaRecorder`.
3. **Timeline UI**: Pistas horizontales con barras arrastrables/redimensionables proporcionales a `duration`.
