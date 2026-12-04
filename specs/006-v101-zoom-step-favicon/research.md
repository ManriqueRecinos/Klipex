# Phase 0 Research: Klipex v1.0.1

## R1. Algoritmo de Numeración Inteligente (`getNextStepNumber`)
- **Decision**: Calcular el siguiente número dinámicamente con un `Set` de los números presentes en `annotations`:
  ```js
  function getNextStepNumber(list) {
    const used = new Set(list.filter((s) => s.type === 'step').map((s) => s.number));
    let n = 1;
    while (used.has(n)) n++;
    return n;
  }
  ```
- **Rationale**: Es $O(k)$ donde $k$ es el número de pasos (típico $< 50$), es 100% inmune a `Delete`, `Backspace`, `Ctrl+Z` (Undo), `Ctrl+Y` (Redo) y `Limpiar todo`, y cumple exactamente el ejemplo del usuario: si existen `1, 2, 3, 4, 5` y borra `5` → `5`; si borra `3` → `3`.

## R2. Zoom Anclado al Cursor (`Ctrl + scroll`) y Paneo Lateral (`Shift + scroll`) en `editor.js`
- **Decision**:
  1. Escalar el tamaño CSS del `<canvas>` y `.canvas-wrapper` (`width = baseDisplayW * zoom`, `height = baseDisplayH * zoom`) dentro de `.canvas-stage` (`overflow: auto`), manteniendo la resolución interna del buffer (`canvas.width`, `canvas.height`) intacta para que el export PNG siempre sea `1:1`.
  2. Al recibir `wheel` con `e.ctrlKey`:
     - Prevenir zoom nativo del navegador (`e.preventDefault()`).
     - Calcular la posición relativa del cursor respecto al wrapper antes del cambio: `relX = (e.clientX - wrapperRect.left) / wrapperRect.width`, `relY = (e.clientY - wrapperRect.top) / wrapperRect.height`.
     - Aplicar el nuevo `zoom` (`Math.min(5, Math.max(0.25, zoom * factor))`).
     - Ajustar `stage.scrollLeft` y `stage.scrollTop` inmediatamente para que `(relX * newWidth, relY * newHeight)` quede exactamente bajo `(e.clientX, e.clientY)` del viewport.
  3. Al recibir `wheel` con `e.shiftKey`:
     - `e.preventDefault()` y sumar `stage.scrollLeft += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY)`.
- **Rationale**: Usar tamaño CSS explícito sobre `.canvas-wrapper` en lugar de `transform: scale()` hace que las barras de desplazamiento nativas de `.canvas-stage` reflejen exactamente el área ampliada y `getCanvasCoords(e)` siga funcionando con precisión sub-píxel sin cálculos extra.

## R3. Lupa / Zoom en el Recorte `Alt + S` (`src/crop.html`)
- **Decision**: Añadir botón **Lupa** (`#btn-zoom`, icono `zoom-in` de Lucide) en `#floating-toolbar` que cicla entre `1x`, `1.5x`, `2x`, `3x` (y también responde a `Ctrl + scroll` cuando `phase === 'annotate'`). Al hacer zoom $> 1\times$ dentro de `crop.html`, se aplica un contenedor/transformación centrada en la selección `selBox` (con desplazamiento por `Shift+scroll` / `scroll` normal) y `toCanvas(cx, cy)` convierte las coordenadas de pantalla tomando en cuenta el `getBoundingClientRect()` real del canvas transformado.
- **Rationale**: Mantiene la exportación `exportCroppedDataUrl()` intacta (`1:1` sobre `bgCanvas` y `drawCanvas`), mientras permite al usuario acercar detalles pequeños dentro del recorte antes de dibujar.

## R4. Favicon Web Nítido (`docs/favicon.png`)
- **Decision**: Reutilizar la lógica de recorte de margen transparente de `scripts/generate-ico.js` para generar `docs/favicon.png` (`64×64` PNG RGBA sin margen excesivo) y actualizar `<link rel="icon" type="image/png" href="./favicon.png" />` en `docs/index.html`.
- **Rationale**: Los navegadores muestran los favicons en `16×16` o `32×32`; al quitar el ~22% de padding transparente de `logo.png`, el icono azul ocupa toda la pestaña igual que en la bandeja del sistema.
