# Implementation Plan: Barra flotante, cola editable, captura estable y editor de video más limpio

**Branch**: `fix/barra-captura-editor-cola-video` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

## Resumen

Siete áreas de cambio más un bug de arranque de grabación. Se agrupan en tres bloques, en este orden:

1. **Bugs que impiden usar la app** (US9, US5, US6): grabación sin error de intervalo, congelamiento al capturar desde el editor, ventana de selección inmóvil.
2. **Modelo de datos y edición** (US2, US3): anotaciones persistidas en la cola y rotación por elemento. Son el mismo cambio de modelo, por eso van juntos.
3. **Interfaz** (US1, US4, US7, US8): barra configurable, miniaturas de la cola, pulido visual y optimización.

## Contexto técnico

| Área | Hoy | Cambio |
| :--- | :--- | :--- |
| Barra | `app/toolbar.rs`: borde derecho fijo, `snap_to_edge` solo en vertical | Posición en cuatro bordes; colocación y `snap_to_edge` por borde |
| Colapso | `toolbar.js`: `>` fijo | Flecha según borde y estado |
| Opacidad | No existe | Ajuste global `toolbarOpacity` (0.3–1, por defecto 0.85) en `store.rs` |
| Cola | `store.rs` `QueueItem { id, data_url, created_at }` | Añadir `annotations: Option<Value>` (JSON) |
| Editor | Anotaciones en memoria (`perItemAnnotations` en `editor.js`) | Serializar al guardar la cola y cargar al editar |
| Rotación | No existe en el modelo | Campo `angle` en cada anotación; tirador en `editor-design.js` |
| Captura en editor | Congelamiento no reproducido | Reproducir, luego corregir (ver Fase A) |
| Selección | `capture.rs` `open_crop`: frameless, `resizable=false` | Bloquear arrastre de la ventana (ver Fase A) |
| Grabación | `core/video.rs`: intervalo `Custom` sin reintento | Reintento con `MinimumUpdateIntervalSettings::Default` |

## Constitution Check

La constitución en `.specify/memory/constitution.md` es todavía la plantilla sin rellenar: no define principios. No hay restricciones que comprobar. Se propone rellenarla en una tarea aparte, fuera de esta rama.

## Fases

### Fase A: bugs bloqueantes (P1)

**A1. Grabación con intervalo** (`core/video.rs`)
- Añadir un tercer intento de `Handler::start_free_threaded` con `MinimumUpdateIntervalSettings::Default`, tras el de `Custom`. El pacer ya fija el ritmo de fotogramas, así que el intervalo del sistema no es necesario.
- Test de Rust: la función que construye los intentos se puede probar sin ventana si se extrae la lista de configuraciones.

**A2. Congelamiento con Alt+S dentro del editor** (`features/capture.rs`)
- Reproducir antes de tocar código: con el editor abierto y con cambios, pulsar Alt+S repetidamente. Registrar los pasos y la salida de consola.
- Hipótesis a verificar: `open_crop` oculta y muestra ventanas (`set_position`, `set_size`, `visible`) en el mismo hilo que el editor, y el editor espera un evento `crop-ready` que a veces no llega; el temporizador de emergencia no cubre todos los casos.
- Corrección prevista: quitar la espera síncrona del editor, y dejar que la captura llegue como evento independiente.

**A3. Ventana de selección inmóvil** (`features/capture.rs`, `features/recording.rs`)
- Reproducir: arrastrar la ventana de recorte y de grabación fuera del recuadro.
- Corrección prevista: para la ventana de selección, usar `set_position` tras cada `Moved` (igual que `snap_to_edge`) o bloquear el arrastre desde `crop.js` y `recording` (`data-tauri-drag-region` ausente y `start-dragging` no usado). Se decide al reproducir.

### Fase B: modelo de datos (P1–P2)

**B1. Persistir anotaciones en la cola** (`core/store.rs`, `editor/editor.js`)
- `QueueItem` gana `annotations: Option<Value>`. Al leer un índice antiguo, el campo es `None` (compatibilidad hacia atrás).
- El editor guarda la lista de anotaciones en JSON al cambiar de elemento o al cerrar, usando el mismo formato que ya usa `cloneAnnotations`.
- Tests de Rust: ida y vuelta del índice con y sin anotaciones.

**B2. Rotación por elemento** (`editor/editor.js`, `editor/editor-design.js`)
- Cada anotación gana `angle` (por defecto 0). Se aplica con transformación alrededor del centro del elemento.
- Tirador de rotación en la selección; Mayús ajusta a 15°.
- Tests de vista: `tests/` con `node --test` para normalización de ángulos.

### Fase C: interfaz (P1–P3)

**C1. Barra en cuatro bordes** (`app/toolbar.rs`, `src/toolbar/`)
- Generalizar `place_toolbar` y `snap_to_edge` con un enum `Edge { Top, Bottom, Left, Right }`.
- La posición se guarda en `settings.json` (`toolbarEdge`).
- La flecha de colapso se calcula con el borde (`toolbar.js`).

**C2. Opacidad y botón de app** (`src/toolbar/`, `app/settings.rs`)
- `toolbarOpacity` en `settings.json` y aplicado con CSS `opacity` en el contenedor de la barra, sin tocar los botones de fondo.
- Nuevo botón "Abrir Klipex" que llama a la ventana principal; el botón de editor queda separado.

**C3. Cola como desplegable** (`src/editor/`, `editor-shell.js`)
- Quitar la barra fija con la imagen activa.
- Desplegable con `:hover` y transición de la barra de tareas; la miniatura activa se resalta.

**C4. Pulido visual** (`editor-design.js`, `src/video-editor/`)
- Un único módulo de diseño con grosores de punta, tiradores y color de selección.
- Revisar la flecha del editor de video con capturas antes y después.

**C5. Optimización** (`features/recording.rs`, `core/video.rs`)
- Medir antes: CPU con la barra abierta y sin grabar, tiempo de arranque.
- El `pacer` envía fotogramas cada `interval/2` aunque no haya cambios. Se evalúa dormirlo mientras no se graba.
- Solo se cambia lo que una medición muestre como costo.

## Riesgos

- **A2** puede tener una causa fuera de Klipex (por ejemplo, el atajo global en conflicto). Si no se reproduce, se documenta en `research.md` antes de cambiar código.
- **B1** cambia el formato de `queue.json`. Hay que mantener la lectura del formato anterior.
- **A3** depende del comportamiento de WebView2 con ventanas sin decoración; la prueba es manual en Windows.

## Verificación

- `pnpm test` (vistas) y `pnpm test:rust` (lógica).
- Pruebas manuales en Windows 11 para A2, A3 y C1–C3; registro de cada resultado en `quickstart.md`.
