# Research: Configuraciones y Carrusel de Cola

## Decisiones Técnicas

1. **Persistencia de Configuraciones (`settings.json`)**
   - **Decisión**: Guardar un archivo JSON en `path.join(app.getPath('userData'), 'settings.json')` usando `fs.promises` desde `src/main.js`.
   - **Razón**: Cero dependencias externas, lectura/escritura rápida y compatible con Windows, macOS y Linux.

2. **Registro Dinámico de Atajos Globales (`globalShortcut`)**
   - **Decisión**: Al guardar un nuevo atajo en Configuraciones, `main.js` ejecuta `globalShortcut.unregister(oldShortcut)` y `globalShortcut.register(newShortcut, ...)`, validando que el nuevo acelerador sea válido y no esté ocupado.
   - **Razón**: Evita reiniciar la aplicación para aplicar cambios de teclas de captura.

3. **Internacionalización (i18n ES/EN)**
   - **Decisión**: Crear `src/i18n.js` con un diccionario clave-valor (`es`, `en`) y atributos `data-i18n` en HTML, notificando por IPC (`settings:updated`) a las ventanas abiertas.
   - **Razón**: Ligero, sin dependencias y fácil de mantener.

4. **Carrusel de Cola de Capturas (`queue.html`)**
   - **Decisión**: Mantener un arreglo ordenado `captureQueue` en `main.js` (cada captura agregada a la cola recibe `id`, `dataUrl`/`filePath`, `createdAt`, `dimensions`). Al abrir la vista flotante `queue.html`, se renderiza un carrusel horizontal ordenado con botones prev/next y tarjetas con overlay al `:hover` para **Editar** y **Eliminar**.
   - **Razón**: Separar `queue.html` como ventana flotante independiente evita recargar `toolbar.html` y permite navegar cómodamente múltiples capturas.
