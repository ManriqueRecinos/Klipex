# Notas de la Versión — Klipex

## Versión `1.0.0` (2026-12-04)

Primera versión estable de **Klipex | Captura, edita y pega**, lista para producción en **Windows 10/11 (64 bits)**, **macOS** y **Linux**.

### Capturas rápidas
- **`Alt + S` (`⌥ + S` en macOS)**: captura por recorte con barra flotante movible para anotar directamente sobre la selección.
- **`Ctrl + Shift + S` (`⌘ + Shift + S` en macOS)**: captura de pantalla completa, con selector visual si tienes varios monitores.
- **Lupa** (`1x`, `1.5x`, `2x`, `3x`) y `Ctrl + scroll` para anotar detalles con precisión sin alterar la exportación `1:1`.
- **Cola de capturas persistente**: envía varias capturas a la cola (`Alt + Click izquierdo`), edítalas una por una desde el carrusel y recupéralas incluso después de cerrar la aplicación.
- **Extracción de texto (OCR)** nativa en Windows 10/11, desde la barra de recorte o el editor, con copia automática al portapapeles.

### Editor vectorial
- Herramientas: **Seleccionar (`V`)**, **Flecha**, **Línea (`L`)**, **Recuadro**, **Lápiz**, **Resaltador (`H`)**, **Texto**, **Numeración (`1, 2, 3…`)** y **Desenfoque/Máscara**.
- **Numeración inteligente**: al borrar un paso, el siguiente reutiliza el menor número disponible.
- Mueve, redimensiona, cambia color y grosor, edita textos con doble clic, y usa **Deshacer (`Ctrl + Z`)** y **Rehacer (`Ctrl + Y`)**.
- **Zoom al cursor** con `Ctrl + scroll`, paneo con `Shift + scroll` y `Ctrl + 0` para volver al 100 %.
- **Selector RGB y presets de color con nombre**, atajos de herramienta personalizables y selección de fuente global.
- Exporta solo cuando tú lo decides: **Copiar (`Ctrl + C`)** o **Guardar PNG (`Ctrl + S`)**. Sin autoguardado.

### Grabación y edición de video
- **Grabar pantalla completa** (`Ctrl + Shift + V`) o **una zona** (`Alt + V`).
- **Barra de control flotante** (`Iniciar F9`, `Pausar/Reanudar F10`, `Detener F11`) con cuenta regresiva de 3 segundos, invisible en la grabación.
- **Calidad configurable**: 720p / 1080p / nativa, 15 / 30 / 60 FPS, bitrate y audio del sistema.
- **Vista previa** al terminar para guardar o descartar. Las grabaciones menores a 1 segundo se descartan automáticamente.
- **Editor de video con línea de tiempo**: zoom `1x`–`10x`, anotaciones por rango de tiempo (flecha, línea, recuadro, texto, numeración, desenfoque, resaltado), panel de medios para añadir audios e imágenes, y deshacer/rehacer.
- **Exportación en segundo plano** a **MP4**, **WebM VP9**, **WebM VP8** o **solo audio**, con barra de progreso.

### Actualizaciones integradas y verificadas
- Pulsa **Buscar actualizaciones** (bandeja del sistema o menú `Configuración`) y se abre una **ventana de actualización propia** donde ves todo el proceso: búsqueda, novedades, descarga con barra de progreso y verificación.
- **Actualización automática en Windows**: descarga el instalador, verifica su **SHA-256** contra `SHA256SUMS.txt`, lo instala sobre tu versión actual conservando tu configuración, y **Klipex se reabre solo** al terminar.
- Puedes cancelar la descarga, omitir una versión o dejarla para más tarde.
- En la versión portable, macOS y Linux, la ventana te lleva a la página oficial de descargas.
- La búsqueda automática al iniciar es **opcional** y está desactivada por defecto: Klipex no se conecta a internet sin una acción tuya.

### Instalador para Windows (`Klipex-Setup.exe`)
- Asistente bilingüe (Español e Inglés) construido con Inno Setup 6.
- Instalación por usuario, sin requerir permisos de administrador por defecto.
- Actualización directa sobre versiones previas, instalación silenciosa (`/SILENT`, `/VERYSILENT`) y desinstalación limpia.
- También disponible como **portable** (`Klipex-Portable.exe`), **`.dmg`** para macOS (Apple Silicon e Intel) y **AppImage** para Linux.

### Uso diario
- **Bandeja del sistema**: Klipex sigue activo en segundo plano, con instancia única e inicio opcional con el sistema