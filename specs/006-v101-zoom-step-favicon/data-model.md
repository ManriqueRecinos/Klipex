# Data Model: Klipex v1.0.1

## 1. `EditorViewportState` (`src/editor.js`)

| Campo | Tipo | Rango / Valor | Descripción |
|-------|------|---------------|-------------|
| `zoom` | `number` | `0.25 .. 5.0` (default `1.0`) | Factor de ampliación sobre el tamaño base ajustado a pantalla |
| `baseWidth` | `number` | `> 0` | Ancho CSS inicial que encaja la captura en `.canvas-stage` |
| `baseHeight` | `number` | `> 0` | Alto CSS inicial proporcional |

## 2. `CropZoomState` (`src/crop.html`)

| Campo | Tipo | Valores | Descripción |
|-------|------|---------|-------------|
| `cropZoom` | `number` | `1 \| 1.5 \| 2 \| 3` | Nivel de lupa activo en fase `annotate` |
| `panX`, `panY` | `number` | px | Desplazamiento del lienzo ampliado dentro de `selBox` |
