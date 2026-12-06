# Notas de la Versión — Klipex

## Versión `1.0.1` (2026-12-05)

- **Klipex se inicia con Windows**: la versión instalada se activa sola al arrancar el equipo y abre directamente la barra, sin splash. Puedes desactivarlo desde la bandeja (**Iniciar con el sistema**) y se respeta tu elección.
- **Barra flotante renovada**: pegada al borde derecho de la pantalla, con estilo de panel del sistema (superficie translúcida, borde sutil y sombra suave), sin recortes ni fondo negro.
- **Barra recogida en una pestaña**: al pasar el mouse, la barra se despliega desde la propia pestaña con una animación fluida y los botones aparecen en cascada; al salir se recoge. Un clic la deja abierta. Al arrastrarla, se mueve solo en vertical y sigue pegada al borde.

## Versión `1.0.0` (2026-12-05)

Primera versión estable de **Klipex | Captura, edita y pega**, lista para producción en **Windows 10/11 (64 bits)**, **macOS** y **Linux**.

### Actualizaciones
- Klipex se actualiza solo desde **Buscar actualizaciones → Instalar versión**: descarga verificada con firma Ed25519 y, cuando es posible, solo los cambios (parche delta).
- La instalación la aplica un ayudante del propio Klipex que espera a que la app se cierre, sustituye o instala la versión nueva y **vuelve a abrir Klipex**. Deja un registro en `updates/update.log`.
- Las novedades se muestran con formato (títulos, tablas, código y avisos).

### Interfaz
- **Texto en varias líneas** con **Ctrl + Enter** o **Shift + Enter**; **Enter** confirma y **Esc** cancela.
- **Barra lateral compacta y contraíble** (botón **›**), que recuerda tu elección.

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

### Grabación de video
- **Grabar pantalla completa** (`Ctrl + Shift + V`) o **una zona** (`Alt + V`).
- **Barra de control flotante** (`Iniciar F9`, `Pausar/Reanudar F10`, `Detener F11`) con cuenta regresiva de 3 segundos, invisible en la grabación.
- **Calidad configurable**: 720p / 1080p / nativa, 15 / 30 / 60 FPS, bitrate y audio del sistema.
- **Vista previa** al terminar para guardar o descartar. Las grabaciones menores a 1 segundo se descartan automáticamente.

### Editor de video (estilo NLE)
- Nueva interfaz inspirada en editores profesionales: **panel de proyecto**, **visor** con transporte, **inspector** y **línea de tiempo** redimensionable.
- **Tiempos exactos**: código de tiempo `HH:MM:SS.mmm` o por fotogramas `HH:MM:SS:FF`, editable a mano (`1:23.450`, `00:01:23:12` o `120f`).
- Avance **fotograma a fotograma** (`←` / `→`, `Shift` para 1 s), `Inicio` / `Fin` y reproducción en bucle.
- **Regla adaptativa** con zoom desde todo el video hasta nivel de fotograma (`Ctrl + rueda`), e **imán** al cabezal, bordes y área de trabajo (`Shift` lo desactiva, `Alt` mueve libre).
- **Área de trabajo In/Out** (`I` / `O`): se exporta solo ese tramo.
- Entrada, salida y duración exactas de cada elemento desde el inspector; **dividir** (`S`), **duplicar** (`Ctrl + D`) y mostrar/ocultar capas.
- Pistas de **audio con forma de onda** y volumen, **imágenes** con proporción fija y **pixelado real** para ocultar información.
- La exportación ahora **incluye el audio** del video y de las pistas añadidas.

### Configuración
- **Atajos de capturas, video y herramientas**: haz clic, pulsa la combinación y listo. Klipex avisa de atajos repetidos, reservados del sistema o ocupados por otra aplicación, y puedes restaurar cada uno o todos.
- **Selector de fuentes** con búsqueda, vista previa en vivo y más de 30 fuentes agrupadas.
- **Cambio de idioma instantáneo** (Español, English, Português, Deutsch) en todas las ventanas, la bandeja y los diálogos.

### Reportar un problema
- Nueva sección para enviar un error **sin tocar código**: describe qué pasó, añade pasos y hasta **5 capturas** (desde tu equipo o la cola). Klipex prepara el correo al desarrollador y abre la carpeta con las capturas para adjuntarlas.

### Barra flotante
- Botones renovados para **capturar zona**, **pantalla completa**, **grabar pantalla** y **grabar zona**, con el atajo configurado en cada descripción.

### Actualizaciones integradas y verificadas
- Pulsa **Buscar actualizaciones** (bandeja del sistema o menú `Configuración`) y se abre una **ventana de actualización propia** donde ves todo el proceso: búsqueda, novedades, descarga con barra de progreso y verificación.
- **Actualización automática en Windows** (instalada o portable): cada release incluye un manifiesto `latest.json` **firmado con Ed25519**. Klipex verifica la firma, comprueba tamaño y **SHA-256** de lo descargado y **se reabre solo** al terminar. Si tienes la versión anterior solo descarga un **parche delta** con los cambios.
- Botones **Omitir esta versión**, **Ver versión en GitHub** e **Instalar versión**; puedes cancelar la descarga.
- En macOS y Linux, la ventana te lleva a la página oficial de descargas.
- La búsqueda automática al iniciar es **opcional** y está desactivada por defecto: Klipex no se conecta a internet sin una acción tuya.

### Instalador para Windows (`Klipex-Setup.exe`)
- Instalador ligero (pocos MB) con el icono de Klipex.
- Instalación por usuario, sin requerir permisos de administrador por defecto.
- Actualización directa sobre versiones previas, instalación silenciosa (`/S`) y desinstalación limpia.
- También disponible como **portable** (`Klipex-Portable.exe`), **`.dmg`** para macOS (Apple Silicon e Intel) y **AppImage** para Linux.

### Seguridad y código abierto
- Construido con **Tauri 2**: proceso principal en Rust (`src-tauri`) y vistas HTML/JS (`src`).
- Vistas con **CSP estricta** sin scripts inline, IPC validado por remitente y argumentos, y rutas de archivo confinadas a las carpetas de Klipex.
- Pruebas automatizadas con `pnpm test` (vistas) y `pnpm test:rust`.
- Grabación de video nativa (H.264/MP4) con audio del sistema en Windows.

### Uso diario
- **Bandeja del sistema**: Klipex sigue activo en segundo plano, con instancia única e inicio opcional con el sistema
