# Contratos de Interacción: Zoom, Paneo y Numeración (`006-v101-zoom-step-favicon`)

1. **Numeración (`type === 'step'`)**:
   - `getNextStepNumber(annotations)` siempre devuelve el menor entero positivo `>= 1` no usado actualmente.
2. **Editor (`Ctrl + Shift + S`)**:
   - `Ctrl + Wheel`: Zoom `0.25x`–`5.0x` anclado al cursor.
   - `Shift + Wheel`: Desplazamiento horizontal (`scrollLeft`).
   - `Ctrl + 0`: Restablecer zoom a `1.0x`.
3. **Recorte (`Alt + S`)**:
   - Botón Lupa (`#btn-zoom`) en `#floating-toolbar` cicla `1x → 1.5x → 2x → 3x → 1x`.
   - `Ctrl + Wheel` en fase `annotate` ajusta el zoom de la lupa.
