# Notas de la Versión — Klipex

## Versión `1.0.3` (2026-12-08)

### Barra flotante
- **Icono propio para el editor de imágenes**: el botón de ajustes abre el editor.
- **Botón `<` para dejarla abierta**: si la barra se despliega al pasar el ratón, `<` la fija; cuando está fija, `>` la recoge.
- **Opacidad configurable** (30–100 %, por defecto 85 %) en Configuración. Con el ratón encima se muestra al 100 %.
- Ya no parpadea al capturar: se vuelve invisible en su sitio, sin encogerse.

### Capturas
- **`Alt + S` y `Alt + V` no congelan Klipex**, ni dentro ni fuera del editor.
- La ventana de selección **no se mueve** y **no muestra sombra ni marco**: la captura ocupa exactamente la pantalla.
- **El recuadro se puede ajustar** después de dibujarlo, con tiradores en las esquinas y los lados.
- `Alt` ya no activa el menú de la ventana de Windows durante la selección.

### Grabación
- Si Windows rechaza el intervalo mínimo de captura (*"Setting a minimum update interval is not supported"*), Klipex vuelve a intentarlo con la configuración predeterminada, en lugar de fallar.

## Versión `1.0.2` (2026-12-06)

### Correcciones
- **Las actualizaciones desde la app ahora se aplican de verdad.** Si `klipex.exe` seguía en uso, el instalador terminaba sin reemplazarlo y Klipex se reabría en la versión anterior. Ahora espera a que quede libre, comprueba que se reemplazó y lo reintenta si hace falta.
- Si actualizaste a la 1.0.1 desde la app y sigues viendo congelamientos, instala esta versión con el instalador de esta página.

## Versión `1.0.1` (2026-12-06)

### Correcciones
- **Klipex ya no se congela** al hacer una captura (recorte o pantalla completa) o empezar una grabación con el editor de imágenes o de video abierto. La barra lateral entraba en un bucle al intentar volver a pegarse al borde mientras Windows la tenía minimizada.

## Versión `1.0.0` (2026-12-06)

Versión estable de **Klipex | Captura, edita y pega** para **Windows 10/11 (64 bits)**: captura, anota, graba y edita tu pantalla con una app de pocos MB. 100% gratis, sin anuncios y sin cuentas. macOS y Linux: experimentales, sin probar.

### Barra flotante
- Pegada al borde derecho de la pantalla, con estilo de panel del sistema en grises.
- Se recoge en una **pestaña** que se despliega al pasar el mouse; un clic la deja abierta.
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
- **Editor de video** en los grises de la app: línea de tiempo, código de tiempo exacto, avance por fotograma, área In/Out, pistas de audio y pixelado.
- **Corta el video** (**S**) y **arrastra cada tramo a cualquier tiempo**: la línea de tiempo crece según lo muevas. **Quita o restaura tramos** (**X**/**Supr**) y **separa el audio** (**A**) en pistas propias para cortarlo y moverlo aparte.

### Configuración
- Atajos de capturas, video, herramientas y del editor de video (imán, dividir, quitar tramo, separar audio), con aviso de conflictos.
- Idioma instantáneo: Español, English, Português y Deutsch.
- **Reportar un problema**: escribe qué pasó y elige **Gmail**, **Outlook** u otra app de correo; el mensaje se abre ya redactado para que lo revises y adjuntes capturas antes de enviarlo.

### Inicio y actualizaciones
- **Se inicia con Windows**: la versión instalada se activa sola y abre la barra al arrancar el equipo. Puedes desactivarlo desde la bandeja.
- **Actualizaciones verificadas**: ventana propia con novedades, progreso y verificación (firma **Ed25519** y **SHA-256**). Klipex se cierra, aplica la versión nueva y **se vuelve a abrir solo**; si algo falla, lo deja anotado en `updates/update.log`.
- La búsqueda automática es opcional y está desactivada por defecto.

### Instalación y seguridad
- `Klipex-Setup.exe` por usuario y sin permisos de administrador, o `Klipex-Portable.exe` sin instalar.
- Hecho con **Tauri 2** (Rust + HTML/JS): CSP estricta, IPC validado y archivos confinados a las carpetas de Klipex.
