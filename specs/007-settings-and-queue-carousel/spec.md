# Feature Specification: Configuraciones en Barra Flotante y Carrusel de Cola de Capturas

**Feature Branch**: `007-settings-and-queue-carousel`  
**Created**: 2026-12-04  
**Status**: Draft  
**Input**: Barra flotante con icono de tuerca (Configuraciones: teclas de captura, idioma, opciones de captura) y opción flotante para ver imágenes en cola en un carrusel ordenado con acciones al hover (editar / eliminar) y edición al clic.

## User Scenarios & Testing

### User Story 1 - Configuraciones desde la barra flotante (Priority: P1)
Como usuario, quiero un icono de tuerca/engranaje en la barra flotante para abrir un panel de **Configuraciones** donde pueda cambiar las teclas de captura (atajos), el idioma de la interfaz y opciones visibles al momento de hacer la captura.

**Acceptance Scenarios**:
1. **Given** la barra flotante visible, **When** hago clic en el icono de tuerca, **Then** se abre la ventana/panel de Configuraciones.
2. **Given** el panel de Configuraciones abierto, **When** cambio el atajo de teclado de captura y guardo, **Then** el nuevo atajo se registra globalmente en Electron y persiste entre reinicios.
3. **Given** el panel de Configuraciones abierto, **When** cambio el idioma (ej. Español / English), **Then** la interfaz actualiza sus textos al idioma seleccionado y persiste.
4. **Given** el panel de Configuraciones abierto, **When** activo/desactivo opciones de visualización durante la captura, **Then** el overlay de captura respeta esas preferencias.

### User Story 2 - Carrusel de imágenes en cola desde la barra flotante (Priority: P1)
Como usuario, quiero una opción en la barra flotante para abrir la vista de **imágenes en cola** en orden (carrusel/collage ordenado), donde al pasar el mouse encima de una imagen aparezcan las opciones de **Editar** o **Eliminar**, y al hacer clic pueda comenzar a editarla.

**Acceptance Scenarios**:
1. **Given** capturas realizadas en cola, **When** abro la opción de cola desde la barra flotante, **Then** veo las imágenes ordenadas en un carrusel interactivo.
2. **Given** el carrusel abierto, **When** paso el cursor sobre una imagen, **Then** se muestran los botones de acción **Editar** y **Eliminar**.
3. **Given** el hover sobre una imagen, **When** hago clic en la imagen o en **Editar**, **Then** se abre el editor con esa imagen cargada.
4. **Given** el hover sobre una imagen, **When** hago clic en **Eliminar**, **Then** la imagen se elimina de la cola y el carrusel se actualiza manteniendo el orden.
