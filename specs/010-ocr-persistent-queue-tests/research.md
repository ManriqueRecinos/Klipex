# Research: OCR, Cola Persistente y Tests

1. **OCR sin aumentar el peso del `.exe`**: En Windows 10/11, `Windows.Media.Ocr.OcrEngine` viene integrado en el sistema operativo y puede invocarse desde Node.js vía `powershell.exe` sobre un PNG temporal en `< 800ms`, sin descargar modelos ni sumar ~40 MB de Tesseract.
2. **Cola persistente**: Guardar un índice `queue.json` con `{ id, filePath, createdAt }` y cada imagen como `queue-cache/<id>.png` evita que `settings.json` o `queue.json` crezcan con Base64 gigante.
3. **Tests nativos**: `node --test` viene incluido en Node 22 sin instalar Jest/Vitest.
