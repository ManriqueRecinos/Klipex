# Data Model: Configuraciones y Cola de Capturas

## 1. `AppSettings` (persistido en `userData/settings.json`)

| Campo | Tipo | Default | Descripción |
| :--- | :--- | :--- | :--- |
| `captureShortcut` | `string` | `"CommandOrControl+Shift+S"` | Acelerador global de Electron para iniciar captura |
| `language` | `"es" \| "en"` | `"es"` | Idioma activo de la interfaz |
| `captureOptions.showDimensions` | `boolean` | `true` | Mostrar dimensiones (px) durante el recorte |
| `captureOptions.showCrosshair` | `boolean` | `true` | Mostrar guías/cruz de alineación al capturar |
| `captureOptions.hideToolbarOnCapture` | `boolean` | `true` | Ocultar barra flotante mientras se selecciona área |

## 2. `QueueItem` (en memoria en `main.js`)

| Campo | Tipo | Descripción |
| :--- | :--- | :--- |
| `id` | `string` | Identificador único (ej. timestamp + sufijo) |
| `dataUrl` | `string` | Imagen en Base64/PNG lista para previsualización y edición |
| `width` | `number` | Ancho en píxeles |
| `height` | `number` | Alto en píxeles |
| `createdAt` | `number` | Timestamp de creación para mantener orden cronológico |
