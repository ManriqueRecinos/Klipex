# Notas de la Versión — Klipex

## Versión `1.0.2` (2026-12-06)

- **Cursor de recorte visible**: al capturar con **Alt + S**, en el editor y al elegir la zona de video, la cruz es blanca con contorno oscuro y centro azul, y se distingue sobre cualquier fondo.
- **Editar desde la cola**: el botón **Editar** abre en el editor la imagen que elegiste, tanto si el editor estaba cerrado como si ya estaba abierto.

## Versión `1.0.1` (2026-12-05)

Versión estable de **Klipex | Captura, edita y pega** para **Windows 10/11 (64 bits)**, **macOS** y **Linux**: captura, anota y graba tu pantalla con una app de pocos MB.

### Barra flotante
- Pegada al borde derecho de la pantalla, con estilo de panel del sistema en grises y blancos: superficie translúcida, borde sutil y sombra suave.
- Se recoge en una **pestaña**: al pasar el mouse se despliega desde ella con una animación fluida y los botones aparecen en cascada; un clic la deja abierta. Al arrastrarla se mueve en vertical y sigue pegada al borde.
- Capturar zona, pantalla completa, grabar pantalla o zona, editor, cola y configuración, con el atajo de cada acción en su descripción.

### Capturas
- **`Alt + S`**: recorte con barra de anotación sobre la selección, lupa (`1x`–`3x`) y texto en varias líneas (`Ctrl/Shift + Enter`).
- **`Ctrl + Shift + S`**: pantalla completa, con selector visual si tienes varios monitores.
- **Cola persistente** (`Alt + clic`): guarda varias capturas y recupéralas aunque cierres la app.
- **OCR nativo** (Windows): resalta cada palabra detectada y elige qué texto copiar.

### Editor de imágenes
- Seleccionar, flecha, línea, recuadro, lápiz, resaltador, texto, **numeración inteligente** y desenfoque.
- Deshacer/rehacer, zoom al cursor, colores con nombre, atajos y fuente personalizables.
- **Copiar** (`Ctrl + C`) o **Guardar PNG** (`Ctrl + S`), solo cuando tú lo decides.

### Video
- Graba **pantalla completa** (`Ctrl + Shift + V`) o **una zona** (`Alt + V`) en H.264/MP4 con audio del sistema (Windows), con barra de control `F9`/`F10`/`F11` invisible en la grabación.
- **Editor de video** con línea de tiempo, código de tiempo exacto, avance por fotograma, área In/Out, división de clips, pistas de audio y pixelado.

### Configuración
- Atajos de capturas, video y herramientas, con aviso de conflictos.
- Idioma instantáneo: Español, English, Português y Deutsch.
- **Reportar un problema** con descripción, pasos y hasta 5 capturas.

### Inicio y actualizaciones
- **Se inicia con Windows**: la versión instalada se activa sola y abre la barra al arrancar el equipo. Puedes desactivarlo desde la bandeja.
- **Actualizaciones verificadas**: ventana propia con novedades, progreso y verificación (firma **Ed25519** y **SHA-256**). Klipex se cierra, aplica la versión nueva y **se vuelve a abrir solo**; si algo falla, lo deja anotado en `updates/update.log`.
- La búsqueda automática es opcional y está desactivada por defecto.

### Instalación y seguridad
- `Klipex-Setup.exe` por usuario y sin permisos de administrador, o `Klipex-Portable.exe`; `.dmg` universal para macOS y AppImage para Linux.
- Hecho con **Tauri 2** (Rust + HTML/JS): CSP estricta, IPC validado y archivos confinados a las carpetas de Klipex.
