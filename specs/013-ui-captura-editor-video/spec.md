# Feature Specification: Barra flotante, cola editable, captura estable y editor de video más limpio

**Feature Branch**: `fix/barra-captura-editor-cola-video`

**Created**: 2026-12-07

**Status**: Draft

**Input**: Pruebas de uso real de Klipex 1.0.2 en Windows. Siete puntos: barra lateral configurable, rotación de elementos, edición de elementos desde la cola, miniaturas de la cola, bloqueo al capturar desde el editor, ventana de selección inmóvil, y un editor (captura y video) con elementos más limpios. Además, el error de Graphics Capture al iniciar la grabación.

## Contexto

Klipex usa una barra flotante (`src/toolbar/`), un editor de capturas (`src/editor/`), un editor de video (`src/video-editor/`) y una cola persistente (`src-tauri/src/core/store.rs`). Las funciones de captura y grabación viven en `src-tauri/src/features/`.

Los problemas concretos observados:

- La barra solo puede estar en el borde derecho (`app/toolbar.rs`, `snap_to_edge`), tapa lo que hay detrás y el botón de colapso no cambia de sentido.
- Al editar un elemento de la cola se abre solo su PNG aplanado; las anotaciones vectoriales previas se pierden.
- La cola aparece dos veces en el editor: una barra fija con la imagen activa y el desplegable al pasar el ratón.
- Alt+S dentro del editor a veces congela la app.
- La ventana de selección de recorte y de grabación se puede arrastrar.
- Graphics Capture falla con "Setting a minimum update interval is not supported" en algunos equipos, porque se pide un intervalo mínimo personalizado (`core/video.rs`). El reintento solo cambia el borde, no el intervalo.
- Las flechas y otros elementos del editor de video se ven poco pulidos.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Barra flotante configurable (Priority: P1)

Como usuario, quiero elegir si la barra está arriba, abajo, a la izquierda o a la derecha de la pantalla, con un botón que la colapse (`>` o `<` según el borde), una opacidad ajustable para ver lo que hay detrás, y un botón que abra la aplicación completa.

**Why this priority**: es la queja más frecuente y afecta a todos los usuarios cada día.

**Independent Test**: cambiar la posición en Configuración y comprobar que la barra se recoloca sobre el borde elegido, que el sentido de la flecha coincide con el borde y que la opacidad se aplica sin afectar a los botones.

**Acceptance Scenarios**:

1. **Given** la barra en el borde derecho, **When** elijo "Arriba" en Configuración, **Then** la barra se pega al borde superior, centrada, y la posición se conserva al reiniciar.
2. **Given** la barra abierta, **When** pulso el botón de colapsar, **Then** se oculta hacia su borde y el icono muestra la flecha que la vuelve a abrir (hacia dentro del escritorio).
3. **Given** la barra colapsada, **When** la dejo abierta con su botón, **Then** el icono de colapsar cambia a la flecha contraria y la barra se mantiene abierta.
4. **Given** la opacidad al 60 %, **When** paso la barra sobre una ventana, **Then** se ve la ventana de fondo; los botones siguen siendo legibles.
5. **Given** cualquier posición, **When** pulso el botón de abrir la aplicación, **Then** se abre la ventana principal de Klipex (distinto del botón de editor).

### User Story 2 - Editar elementos de la cola con sus anotaciones (Priority: P1)

Como usuario, quiero que al editar un elemento de la cola se reabran sus anotaciones, para seguir trabajando sin rehacerlas.

**Why this priority**: sin esto la cola pierde trabajo y el usuario no puede retomar una captura anotada.

**Independent Test**: anotar una captura, dejarla en cola, cerrar el editor, reiniciar Klipex, pulsar Editar en la cola y verificar que las flechas, recuadros y textos siguen editables.

**Acceptance Scenarios**:

1. **Given** una captura anotada en cola, **When** pulso Editar, **Then** el editor muestra la imagen base y todas sus anotaciones como objetos seleccionables.
2. **Given** un elemento de la cola editado, **When** lo guardo de nuevo, **Then** las anotaciones nuevas reemplazan a las anteriores en ese mismo elemento.
3. **Given** un elemento de cola guardado por una versión anterior (sin anotaciones), **When** lo abro, **Then** se muestra la imagen tal cual, sin error.

### User Story 3 - Girar elementos 360° (Priority: P2)

Como usuario, quiero girar cualquier elemento ya agregado (flecha, recuadro, texto, numeración, etc.) a cualquier ángulo.

**Why this priority**: mejora de edición importante, pero no bloquea el uso diario.

**Independent Test**: agregar un recuadro, girarlo 45° con el tirador y comprobar que el ángulo se conserva al editar desde la cola.

**Acceptance Scenarios**:

1. **Given** un elemento seleccionado, **When** arrastro el tirador de rotación, **Then** gira en tiempo real y muestra el ángulo.
2. **Given** un elemento girado, **When** lo guardo en la cola y vuelvo a editarlo, **Then** conserva el ángulo.
3. **Given** Mayús mientras giro, **When** suelto el ratón, **Then** el ángulo se ajusta a múltiplos de 15°.

### User Story 4 - Miniaturas de la cola al pasar el ratón (Priority: P2)

Como usuario, quiero que la cola aparezca solo al pasar el ratón por su zona, con estilo de barra de tareas o de macOS, y sin la miniatura fija de la imagen activa.

**Why this priority**: es un cambio visual que no bloquea la edición, pero se nota en cada uso.

**Independent Test**: en el editor, con tres elementos en cola, la barra inferior no muestra miniaturas fijas; al pasar el ratón por la zona aparecen las tres con su estilo.

**Acceptance Scenarios**:

1. **Given** el editor abierto con cola, **When** no paso el ratón por la zona inferior, **Then** no se ve ninguna miniatura fija.
2. **Given** el ratón sobre la zona inferior, **When** entro, **Then** aparece el desplegable con las miniaturas, con el elemento activo resaltado.

### User Story 5 - Capturar desde el editor sin congelarse (Priority: P1)

Como usuario, quiero usar Alt+S (o pantalla completa) dentro del editor sin que Klipex se congele.

**Why this priority**: un congelamiento pierde trabajo sin aviso.

**Independent Test**: con el editor abierto y un elemento anotado, pulsar Alt+S cinco veces seguidas, seleccionar zona en cada una y comprobar que la app responde y ninguna captura se pierde.

**Acceptance Scenarios**:

1. **Given** el editor con cambios sin guardar, **When** pulso Alt+S, **Then** la selección aparece, y al terminar el nuevo elemento se añade sin bloquear la ventana.
2. **Given** una captura cancelada con Esc, **When** vuelvo al editor, **Then** no queda ningún estado bloqueado y el editor responde.

### User Story 6 - Ventana de selección inmóvil (Priority: P2)

Como usuario, quiero que la ventana de selección de captura y de grabación no se pueda arrastrar.

**Why this priority**: molesta, pero no impide capturar.

**Independent Test**: abrir Alt+S, intentar arrastrar la ventana por cualquier punto fuera del recuadro: no se mueve.

**Acceptance Scenarios**:

1. **Given** la ventana de selección abierta, **When** arrastro cualquier parte de la ventana, **Then** la ventana no cambia de posición; el recuadro de selección sí se puede mover.

### User Story 7 - Editor de video con elementos limpios (Priority: P2)

Como usuario, quiero que las flechas, recuadros y tiradores del editor de captura y de video tengan un aspecto limpio y coherente.

**Why this priority**: mejora de pulido, sin cambiar funciones.

**Independent Test**: comparar capturas de pantalla antes y después con las medidas acordadas (grosor, tamaño de puntas, tiradores).

**Acceptance Scenarios**:

1. **Given** una flecha en el editor de video, **When** la veo, **Then** tiene punta proporcional al grosor y bordes nítidos.
2. **Given** un elemento seleccionado, **When** lo veo en captura y en video, **Then** usa los mismos tiradores y el mismo color de selección.

### User Story 8 - Código más simple y rápido (Priority: P3)

Como usuario, quiero que Klipex arranque y responda rápido, sin trabajo innecesario en segundo plano.

**Why this priority**: transversal; se mide, no se supone.

**Independent Test**: medir el tiempo de arranque y el uso de CPU con la barra abierta y sin grabar, antes y después.

**Acceptance Scenarios**:

1. **Given** Klipex abierta sin grabar, **When** mido el uso de CPU durante un minuto, **Then** no hay bucles de fondo que consuman CPU sin necesidad.

### User Story 9 - Grabación sin error de intervalo (Priority: P1)

Como usuario, quiero que la grabación de pantalla empiece en cualquier versión de Windows 10 u 11, aunque no soporte el intervalo mínimo personalizado.

**Why this priority**: es un fallo que impide grabar por completo.

**Independent Test**: en un equipo donde se reproduce el error, pulsar grabar y comprobar que empieza.

**Acceptance Scenarios**:

1. **Given** un equipo que rechaza el intervalo personalizado, **When** inicio la grabación, **Then** se reintenta con la opción predeterminada y la grabación empieza.

## Requirements *(mandatory)*

- **FR-001**: La barra MUST poder anclarse a los cuatro bordes (arriba, abajo, izquierda, derecha) y recordar la elección.
- **FR-002**: El botón de colapsar MUST mostrar la flecha hacia el borde; cuando la barra está colapsada, la flecha MUST indicar cómo volver a abrirla.
- **FR-003**: La opacidad de la barra MUST ser un ajuste global entre 30 % y 100 %, con valor por defecto 85 %.
- **FR-004**: La barra MUST tener un botón para abrir la ventana principal de Klipex, separado del botón de editor.
- **FR-005**: Cada elemento de la cola MUST guardar, además del PNG aplanado, la lista de sus anotaciones en JSON. Un elemento sin esa lista MUST abrirse como imagen simple.
- **FR-006**: Cada anotación MUST tener un campo de ángulo (grados, 0–360) que se conserva al guardar y al editar.
- **FR-007**: La rotación MUST aplicarse a elementos individuales, con un tirador en el editor; Mayús ajusta a pasos de 15°.
- **FR-008**: La barra inferior del editor MUST mostrar la cola solo como desplegable al pasar el ratón, sin miniatura fija de la imagen activa.
- **FR-009**: Alt+S y pantalla completa MUST funcionar dentro del editor sin bloquear la ventana; la captura nueva MUST añadirse sin perder las anotaciones abiertas.
- **FR-010**: La ventana de selección de captura y de grabación MUST no ser arrastrable; solo el recuadro de selección se mueve dentro de ella.
- **FR-011**: La grabación MUST reintentar sin intervalo personalizado si el sistema lo rechaza, en lugar de fallar.
- **FR-012**: Los elementos de captura y de video MUST compartir tiradores, color de selección y grosores de punta definidos en un único módulo de diseño.
- **FR-013**: No MUST añadirse dependencias nuevas sin justificarlas en `plan.md`.

## Success Criteria *(mandatory)*

- **SC-001**: La barra se coloca en los cuatro bordes y la opacidad se ve en las pruebas manuales en Windows 11.
- **SC-002**: Una captura anotada sobrevive a reinicio y se puede editar desde la cola con 100 % de sus elementos seleccionables.
- **SC-003**: Cinco Alt+S seguidos desde el editor no congelan la app en la prueba manual.
- **SC-004**: La ventana de selección no se mueve en ninguno de los 5 intentos de arrastre de la prueba.
- **SC-005**: La grabación empieza en el equipo donde antes fallaba con el error de intervalo.
- **SC-006**: `pnpm test` y `pnpm test:rust` pasan sin fallos nuevos.

## Assumptions

- "App completa" significa la ventana principal de Klipex (la de inicio). Si se refiere a la de Ajustes, se cambia en la fase de clarificación.
- Rotación por elemento, no de la captura entera.
- Opacidad como ajuste global, no al pasar el ratón.
- Las funciones de video siguen siendo solo de Windows.

## Fuera de alcance

- Cambios de firma de código o de instalador.
- Nuevas herramientas de anotación.
- Soporte de video en macOS o Linux.

## Aclaraciones (respuestas del usuario)

- **"App completa"** = ventana principal de Klipex.
- **Alt+S congelado**: no hay pasos fijos. Pasa al abrir el editor tras reiniciar la app (siempre) y a veces dentro del editor. Se resuelve haciendo que Alt+S sea seguro en cualquier contexto, no reproduciendo un caso concreto.
- **Ventana de selección**: es la pantalla completa translúcida que aparece tras Alt+S, antes de dibujar el recuadro. Debe quedar fija.
- **Editar la captura recortada**: el usuario quiere poder ajustar la selección después de dibujarla (no solo volver a empezar).

## Historia añadida: ajustar la selección del recorte (Priority: P1)

Como usuario, quiero poder cambiar el tamaño del recuadro después de dibujarlo, con tiradores en las esquinas y los lados, antes de confirmar la captura.

**Independent Test**: dibujar un recuadro, arrastrar un tirador de cada lado y esquina y comprobar que la captura final coincide con el recuadro ajustado.

- **FR-014**: El recuadro MUST tener tiradores en 8 puntos cuando termina la selección; el tamaño mínimo es 12 px y no puede salir de la pantalla.
