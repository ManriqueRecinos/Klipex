# Notas de la Versión — Klipex

## Versión `1.0.1` (2026-12-04)

Actualización de mejoras y seguridad sobre la `1.0.0`. Se instala sobre tu versión actual conservando tu configuración.

### Editor de video renovado (estilo NLE)
- Nueva interfaz inspirada en editores profesionales: **panel de proyecto**, **visor** con transporte, **inspector** y **línea de tiempo** redimensionable.
- **Tiempos exactos**: código de tiempo `HH:MM:SS.mmm` o por fotogramas `HH:MM:SS:FF`, editable a mano (`1:23.450`, `00:01:23:12` o `120f`).
- Avance **fotograma a fotograma** (`←` / `→`, `Shift` para 1 s), `Inicio` / `Fin` y reproducción en bucle.
- **Regla adaptativa** con zoom desde todo el video hasta nivel de fotograma (`Ctrl + rueda`), e **imán** al cabezal, bordes y área de trabajo (`Shift` lo desactiva, `Alt` mueve libre).
- **Área de trabajo In/Out** (`I` / `O`): se exporta solo ese tramo.
- Entrada, salida y duración exactas de cada elemento desde el inspector; **dividir** (`S`), **duplicar** (`Ctrl + D`) y mostrar/ocultar capas.
- Pistas de **audio con forma de onda** y volumen, **imágenes** con proporción fija y **pixelado real** para ocultar información.
- La exportación ahora **incluye el audio** del video y de las pistas añadidas.

### Configuración rediseñada
- **Atajos de capturas, video y herramientas**: haz clic, pulsa la combinación y listo. Klipex avisa de atajos repetidos, reservados del sistema o ocupados por otra aplicación, y puedes restaurar cada uno o todos.
- **Selector de fuentes** con búsqueda, vista previa en vivo y más de 30 fuentes agrupadas.
- **Cambio de idioma instantáneo** (Español, English, Português, Deutsch) en todas las ventanas, la bandeja y los diálogos.

### Reportar un problema
- Nueva sección para enviar un error **sin tocar código**: describe qué pasó, añade pasos y hasta **5 capturas** (desde tu equipo o la cola). Klipex prepara el correo al desarrollador y abre la carpeta con las capturas para adjuntarlas.

### Barra flotante
- Botones renovados para **capturar zona**, **pantalla completa**, **grabar pantalla** y **grabar zona**, con el atajo configurado en cada descripción.

### Seguridad y estabilidad
- Actualización a **Electron 45**, sandbox en todas las ventanas y herramientas de desarrollo deshabilitadas en la versión instalada.
- Correcciones: el guardado de ajustes ya no falla si otra aplicación ocupa un atajo, y la validación de correos de contacto es correcta.

## Versión `1.0.0` (2026-12-04)

Primera versión estable de **Klipex | Captura, edita y pega**, lista para producción en **Windows 10/11 (64 bits)**, **macOS** y **Linux**.

### Capturas rápidas
- **`Alt + S` (`⌥ + S` en macOS)**: captura por recorte con barra flotante movible para anotar directamente sobre la selección.
- **`Ctrl + Shift + S` (`⌘ + Shift + S` en macOS)**: captura de pantalla completa, con selector visual si tienes varios monitores.
- **Lupa** (`1x`, `1.5x`, `2x`, `3x`) y `Ctrl + scroll` para anotar detalles con precisión sin alterar la exportación `1:1`.
- **Cola de capturas persistente**: envía varias capturas a la cola (`Alt + Click izquierdo`), edítalas una por una desde el carrusel y recupéralas incluso después de cerrar la aplicación.
- **Selector de texto (OCR)** nativo en Windows 10/11, desde la barra de recorte o el editor: resalta cada palabra detectada sobre la imagen y tú eliges qué copiar (arrastra un área, clic en palabras, doble clic para la línea completa, `Ctrl + C` para copiar).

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
- **Actualización automática en Windows**: cada release incluye un manifiesto `latest.json` **firmado con Ed25519**. Klipex verifica la firma, bloquea versiones anteriores (anti-downgrade), comprueba tamaño y **SHA-256** del instalador antes de ejecutarlo, lo instala sobre tu versión actual conservando tu configuración, y **Klipex se reabre solo** al terminar.
- Puedes cancelar la descarga, omitir una versión o dejarla para más tarde.
- En la versión portable, macOS y Linux, la ventana te lleva a la página oficial de descargas.
- La búsqueda automática al iniciar es **opcional** y está desactivada por defecto: Klipex no se conecta a internet sin una acción tuya.

### Instalador para Windows (`Klipex-Setup.exe`)
- Asistente bilingüe (Español e Inglés) construido con Inno Setup 6.
- Instalación por usuario, sin requerir permisos de administrador por defecto.
- Actualización directa sobre versiones previas, instalación silenciosa (`/SILENT`, `/VERYSILENT`) y desinstalación limpia.
- También disponible como **portable** (`Klipex-Portable.exe`), **`.dmg`** para macOS (Apple Silicon e Intel) y **AppImage** para Linux.

### Seguridad y código abierto
- Arquitectura **MVC** con dependencias inyectadas (`src/main`, `src/preload`, `src/renderer`), pensada para contribuir con facilidad.
- Vistas con **CSP estricta** sin scripts inline, IPC validado por remitente y argumentos, y rutas de archivo confinadas a las carpetas de Klipex.
- Suite de pruebas automatizadas con `pnpm test`.

### Uso diario
- **Bandeja del sistema**: Klipex sigue activo en segundo plano, con instancia única e inicio opcional con el sistema