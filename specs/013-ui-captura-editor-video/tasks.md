# Tasks: Barra flotante, cola editable, captura estable y editor de video más limpio

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Formato**: `[ID] [P?] [Historia] descripción`. `[P]` = puede hacerse en paralelo.

## Fase 1: Preparación

- [ ] T001 Reproducir el error de Graphics Capture en un equipo afectado y registrar la versión de Windows y el build (`winver`).
- [ ] T002 Reproducir el congelamiento con Alt+S dentro del editor (A2) y anotar pasos y salida de consola en `research.md`.
- [ ] T003 Reproducir el arrastre de la ventana de selección (A3) y anotar qué ventana se mueve.
- [ ] T004 Medir CPU y arranque con la barra abierta, antes de cambios (C5), en `research.md`.

## Fase 2: Bugs bloqueantes (P1)

- [ ] T010 [US9] Extraer en `core/video.rs` la lista de configuraciones de inicio y añadir el intento con `MinimumUpdateIntervalSettings::Default`.
- [ ] T011 [US9] Test de Rust: la lista contiene el intento predeterminado como último recurso.
- [ ] T020 [US5] Corregir la espera síncrona de `crop-ready` en `features/capture.rs` según lo encontrado en T002.
- [ ] T021 [US5] Verificación manual: cinco Alt+S seguidos desde el editor (SC-003).
- [ ] T030 [US6] Bloquear el arrastre de la ventana de selección en `features/capture.rs` y `features/recording.rs` (A3).
- [ ] T031 [US6] Verificación manual: cinco intentos de arrastre sin mover la ventana (SC-004).

## Fase 3: Modelo de datos (P1–P2)

- [ ] T100 [US2] Añadir `annotations: Option<Value>` a `QueueItem` en `core/store.rs`, con lectura de índices antiguos.
- [ ] T101 [US2] Test de Rust: ida y vuelta del índice con y sin anotaciones.
- [ ] T102 [US2] Guardar las anotaciones en el elemento al cambiar de elemento o cerrar el editor (`editor/editor.js`).
- [ ] T103 [US2] Cargar las anotaciones al editar desde la cola; si faltan, mostrar solo la imagen.
- [ ] T104 [US3] Añadir `angle` a cada anotación; aplicarlo alrededor del centro del elemento.
- [ ] T105 [US3] Tirador de rotación en `editor/editor-design.js`; Mayús ajusta a 15°.
- [ ] T106 [US3] Test de vista (`tests/`): normalización de ángulos.

## Fase 4: Interfaz (P1–P3)

- [ ] T200 [US1] Generalizar `place_toolbar` y `snap_to_edge` con `Edge { Top, Bottom, Left, Right }` en `app/toolbar.rs`.
- [ ] T201 [US1] Guardar `toolbarEdge` en `settings.json` y validarlo en `core/store.rs`.
- [ ] T202 [US1] Flecha de colapso según el borde (`src/toolbar/toolbar.js`).
- [ ] T203 [US1] Ajuste `toolbarOpacity` (0.3–1, por defecto 0.85) y aplicarlo a la barra con CSS.
- [ ] T204 [US1] Botón "Abrir Klipex" separado del botón de editor.
- [ ] T210 [US4] Quitar la barra fija de la imagen activa en el editor.
- [ ] T211 [US4] Desplegable de cola con `:hover` estilo barra de tareas; resaltar el elemento activo.
- [ ] T220 [US7] Un único módulo de diseño con grosores de punta, tiradores y color de selección (`editor-design.js`).
- [ ] T221 [US7] Aplicar el módulo al editor de video (`src/video-editor/`), con la flecha revisada.
- [ ] T230 [US8] Evaluar pausar el `pacer` de video fuera de la grabación; aplicar solo si T004 muestra costo.

## Fase 5: Verificación final

- [ ] T300 `pnpm test` y `pnpm test:rust` sin fallos nuevos (SC-006).
- [ ] T301 Pruebas manuales en Windows 11: T021, T031, SC-001, SC-002, SC-005.
- [ ] T302 Registro de resultados en `quickstart.md`.

## Dependencias

- T001–T004 antes de cualquier cambio de código de su fase.
- T010 bloquea T011.
- T100 bloquea T101–T103.
- T104 bloquea T105–T106.
- T200 bloquea T201–T202.
- Fase 2 y Fase 3 son independientes entre sí; Fase 4 depende de Fase 3 en T210–T211 (la cola necesita el modelo).
