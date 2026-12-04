# Notas de la Versión — Klipex

## Versión `1.0.5` (2026-12-04)

### Novedades y mejoras
- **Extracción de texto (OCR)**:
  - Extracción de texto directa mediante OCR nativo en Windows 10/11 tanto desde la barra de recorte rápido (`Alt + S`) como en el editor principal, copiando el resultado al portapapeles.
- **Cola de capturas persistente en disco**:
  - Las capturas enviadas a la cola ahora se persisten en disco (`userData/queue-cache`), manteniéndose intactas tras cerrar o reiniciar la aplicación.
- **Herramienta Línea (`L`) en Editor y Video**:
  - Incorporada nueva herramienta de Línea recta con atajo configurable en editor de imágenes y editor de video.
- **Internacionalización y Fuentes**:
  - Soporte multiidioma ampliado con traducción global dinámica (`app-i18n.js`) para Español, English, Português y Deutsch.
  - Soporte de selección de fuente global y mejoras de renderizado con scrollbars estilizados consistentes.
- **Suite de pruebas automatizadas**:
  - Añadida suite de pruebas con `node:test` (`npm test`) validando estructura de archivos, sintaxis de módulos y reglas de estilo.

---

## Versión `1.0.4` (2026-12-04)

### Novedades y mejoras
- **Editor de Video con Timeline (`video-editor`)**:
  - Línea de tiempo interactiva con regla superior exacta, zoom (`1x`–`10x`) con centésimas (`00:00.00`), panel redimensionable y cabezal en vivo.
  - Herramientas por rango de tiempo (`startTime` → `endTime`): **Seleccionar y modificar (`V`)**, **Flecha (`1`)**, **Recuadro (`2`)**, **Texto (`4`)**, **Numeración `1,2,3` (`5`)**, **Desenfoque (`6`)**, **Resaltar** y **Color RGB**.
  - Historial completo **Deshacer (`Ctrl + Z`)** y **Rehacer (`Ctrl + Y`)**.
  - **Panel lateral de Medios**: importa audios e imágenes y arrástralos directamente al timeline (las imágenes se pueden mover y redimensionar en el visor).
  - **Exportación en segundo plano**: menú desplegable directo (**MP4**, **WebM VP9**, **WebM VP8**, **Solo Audio**) con barra de progreso (`0% → 100%`) y diálogo para elegir dónde guardar.
- **Mejoras en Grabación de Video**:
  - Cuenta regresiva gigante (`3 → 2 → 1`) centrada en pantalla al presionar **Iniciar (`F9`)**.
  - Grabaciones menores a 1 segundo se descartan automáticamente con aviso sin abrir el editor.
  - Optimización de rendimiento en captura de región (`alpha: false`, `desynchronized: true` y throttle al FPS configurado).
- **Capturas y Cola**:
  - Al editar una imagen de la cola se cierra automáticamente el modal de cola; `pickerWindow` oculto en capturas de pantalla completa.
- **Contribuciones**:
  - Reglas de SpecKit en `CONTRIBUTING.md` y skill `klipex-contributing-specs` para redirigir specs de contribuidores a `specs-contributing/`.

---

## Versión `1.0.3` (2026-12-04)

### Novedades y mejoras
- **Grabación de video nativa (`.webm`)**:
  - **Grabar pantalla completa** (`Ctrl + Shift + V` con selector de monitor) y **Grabar zona recortada** (`Alt + V` con contorno punteado sin interferir con tus clics).
  - **Barra de control flotante** (`Iniciar F9`, `Pausar/Reanudar F10`, `Detener F11`) con cuenta regresiva de 3 segundos e invisible en la grabación (`setContentProtection`).
  - **Calidad configurable** en Configuraciones → Video (720p/1080p/Nativa, 15/30/60 FPS, bitrate y audio del sistema).
  - **Caché y vista previa** al finalizar para guardar manualmente o eliminar.
- **Colores RGB y presets con nombre**: Selector RGB en el editor y pestaña **Colores** en Configuraciones.
- **Atajos y herramientas**: Atajos personalizables para herramientas (incluyendo **Resaltar `H`**) y envío directo a cola (`Alt + Click izquierdo`).
- **Editor y barra flotante**: Acceso directo al editor desde la barra flotante y carrusel inferior auto-ocultable.

---

## Versión `1.0.2` (2026-12-04)

### Novedades y mejoras
- **Configuraciones desde la barra flotante**: Nuevo icono de tuerca para personalizar el atajo de captura, idioma (`ES`/`EN`) y opciones visuales al capturar.
- **Carrusel de cola de capturas**: Nuevo acceso flotante para ver las imágenes en cola en orden, con acciones de **Editar** y **Eliminar** al pasar el cursor y edición directa al hacer clic.
- **Barra flotante compacta (~45% más pequeña)**: Diseño optimizado para ocupar menos espacio en pantalla.
- **Rendimiento y fluidez**: Optimización de comunicaciones IPC y transiciones aceleradas por GPU.

---

## Versión `1.0.1` (2026-12-03)

### Novedades y mejoras
- **Cola de capturas en memoria**: Toma múltiples capturas (`Alt + S` con `+ Cola` o `Ctrl + Shift + S`) y edítalas una por una desde la barra de cola del editor antes de copiarlas o guardarlas en `Imágenes\Klipex`.
- **Numeración inteligente (`1, 2, 3...`)**: Al borrar cualquier paso numerado, el siguiente reutiliza automáticamente el menor número disponible (por ejemplo, si borras el `3`, el próximo será `3`).
- **Lupa en `Alt + S`**: Botón de Lupa (`1x`, `1.5x`, `2x`, `3x`) y `Ctrl + scroll` para acercar y anotar detalles con precisión sin alterar la exportación `1:1`.
- **Zoom al cursor y paneo en el Editor (`Ctrl + Shift + S`)**: Acerca o aleja con `Ctrl + scroll` anclado exactamente al punto bajo tu cursor, y desplázate lateralmente con `Shift + scroll` (`Ctrl + 0` para volver a `100%`).
- **Favicon web nítido**: Icono recortado `64×64` en la pestaña del sitio web de descarga.

---

## Versión `1.0.0` (2026-12-03)

Primera versión estable lista para producción en **Windows 10/11 (64 bits)**, **macOS** y **Linux**.

### Novedades principales
- **Instalador profesional para Windows (`ScreenShot-Setup.exe`)**:
  - Asistente bilingüe (Español e Inglés) construido con Inno Setup 6.
  - Instalación por usuario sin requerir permisos de administrador por defecto.
  - Soporte de actualización directa sobre versiones previas, modo silencioso (`/VERYSILENT`) y desinstalación limpia.
- **Actualizaciones integradas y verificadas (`SHA-256`)**:
  - Comprobación de nuevas versiones desde el icono de la bandeja del sistema o el menú `Configuración` del editor.
  - Verificación criptográfica contra `SHA256SUMS.txt` antes de ejecutar cualquier actualización.
- **Pantalla de carga y ejecución en segundo plano**:
  - Splash screen con identidad visual al iniciar manualmente.
  - Persistencia en System Tray, bloqueo de instancia única e inicio opcional con el sistema (`--hidden`).
- **Capturas rápidas y editor vectorial en memoria**:
  - **`Alt + S` (`⌥ + S` en macOS)**: Captura por recorte con barra flotante movible y anotaciones al vuelo.
  - **`Ctrl + Shift + S` (`⌘ + Shift + S` en macOS)**: Captura de pantalla completa con soporte multimonitor.
  - Herramientas vectoriales editables: Seleccionar (`V`), Flecha, Recuadro, Lápiz, Resaltador, Texto, Numeración (`1,2,3`), Opacar/Máscara, Deshacer (`Ctrl+Z`) y Rehacer (`Ctrl+Y`).
  - Sin autoguardado invasivo: exporta solo al pulsar **Copiar (`Ctrl+C`)** o **Guardar PNG (`Ctrl+S`)**.

### Más información y código fuente
- Repositorio oficial: https://github.com/ManriqueRecinos/ScreenShot
- Descargas y sumas SHA-256: https://github.com/ManriqueRecinos/ScreenShot/releases/latest
