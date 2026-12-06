# Notas de la Versión — Klipex

## Versión `1.0.1` (2026-12-06)

### Reportar un problema
- El correo ya no se queda en una carpeta local: elige **Enviar con Gmail**, **Enviar con Outlook** u **Otra app de correo** y se abre el mensaje ya redactado. Las capturas quedan **copiadas en el portapapeles**: pulsa **Ctrl+V** dentro del mensaje para adjuntarlas (la carpeta también se abre por si prefieres arrastrarlas).

### Editor de video
- Mismos colores grises que el resto de la aplicación.
- **Cortar el video**: pulsa **S** (o ✂) para dividir el video en el cabezal. Cada tramo se **arrastra libremente a cualquier tiempo** y sus bordes se recortan; la línea de tiempo crece según lo vayas moviendo. Los huecos sin video se ven en negro.
- **Quitar o restaurar un tramo**: selecciona un tramo y pulsa **X** o **Supr** (o ⌫). Se ve rayado y no se reproduce ni se exporta; vuelve a pulsar para restaurarlo.
- **Separar el audio** (**A** o el icono): el sonido del video pasa a pistas propias que puedes dividir, mover, borrar por partes o bajar de volumen.
- **Atajos configurables** para el imán (**M**), dividir (**S**), quitar tramo (**X**) y separar audio (**A**), en Configuración → Video.

### Rendimiento
- Pulsar varias veces el atajo de captura (o mantenerlo) ya no encola capturas una tras otra: mientras hay una en curso, las repeticiones se ignoran.

### Página web
- Nueva página de descarga, sobria y con los colores de la app, el instalador y la versión portable de Windows a un clic y la explicación del aviso de SmartScreen.

## Versión `1.0.0` (2026-12-06)

Versión estable de **Klipex | Captura, edita y pega** para **Windows 10/11 (64 bits)**, **macOS** y **Linux**: captura, anota y graba tu pantalla con una app de pocos MB.

### Barra flotante
- Pegada al borde derecho de la pantalla, con estilo de panel del sistema en grises y blancos: superficie translúcida, borde sutil y sombra suave.
- Se recoge en una **pestaña**: al pasar el mouse se despliega desde ella con una animación fluida y los botones aparecen en cascada; un clic la deja abierta. Al arrastrarla se mueve en vertical y sigue pegada al borde.
- Capturar zona, pantalla completa, grabar pantalla o zona, editor, cola y configuración, con el atajo de cada acción en su descripción.

### Capturas
- **`Alt + S`**: recorte con una cruz bien visible sobre cualquier fondo, barra de anotación sobre la selección, lupa (`1x`–`3x`) y texto en varias líneas (`Ctrl/Shift + Enter`).
- **`Ctrl + Shift + S`**: pantalla completa, con selector visual si tienes varios monitores.
- **Cola persistente** (`Alt + clic`): guarda varias capturas, recupéralas aunque cierres la app y abre cualquiera en el editor con **Editar**.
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
