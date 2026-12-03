# Feature Specification: Mejoras de UI e Iconografía Local

**Feature Branch**: `002-ui-polish`  
**Created**: 2026-12-03  
**Status**: Draft  

## User Scenarios & Testing

### User Story 1 — Iconos Locales y Barra Flotante Pulida en `Alt + S` (Priority: P1)
Como usuario, quiero que la barra flotante de `Alt + S` use una librería de iconos profesional descargada localmente (`.min.js` / `.min.css` en `src/vendor/`), con un diseño visual más limpio y el botón de arrastre (`grip`) siempre visible.

**Independent Test**:
- La app funciona 100% offline usando los iconos locales en `src/vendor/`.
- Al capturar con `Alt + S`, el icono de arrastre y todos los botones de herramientas se muestran nítidos y alineados.

### User Story 2 — Barra de Título y Menú en Editor `Ctrl + Shift + S` (Priority: P1)
Como usuario, quiero que la ventana del editor (`Ctrl + Shift + S`) tenga una barra de título personalizada con botones de **Minimizar**, **Maximizar/Restaurar** y **Cerrar**, además de una **barra de menús** (Archivo, Edición, Configuración) para acceder a opciones y atajos.

**Independent Test**:
- Los botones Minimizar, Maximizar/Restaurar y Cerrar funcionan correctamente en Windows/Linux/macOS.
- La barra de menús permite abrir acciones rápidas y ver/ajustar configuración.
