# Quickstart & Validación: `004-fix-preload-crop`

## Prerrequisitos
- Windows 10/11, macOS o Linux
- Node.js 18+ y `pnpm` 9+
- Ninguna instancia previa colgada de `electron.exe` o `ScreenShot.exe`

## Ejecución en Desarrollo

```powershell
# 1. Asegurar que no queden procesos previos bloqueando caché
taskkill /F /IM electron.exe 2>$null
taskkill /F /IM ScreenShot.exe 2>$null

# 2. Iniciar aplicación
pnpm start
```

## Escenarios de Validación End-to-End

1. **Verificación del puente IPC y barra flotante**:
   - Al ejecutar `pnpm start`, la barra flotante aparece en el borde derecho con fondo transparente limpio y sin errores de `preload.js` en la terminal.
   - Hacer clic en el botón **Minimizar (`—`)** oculta la barra al System Tray; hacer clic en el ícono del Tray la vuelve a mostrar.
   - Pasar el cursor sobre el botón principal muestra el tooltip `Capturar recorte (Alt+S)`.

2. **Captura por recorte (`Alt + S`) y selección con mouse**:
   - Presionar `Alt + S` (o clic en el botón de cámara de la barra flotante).
   - La pantalla muestra inmediatamente la captura congelada con el overlay semitransparente (cero pantalla negra).
   - Arrastrar con clic izquierdo dibuja el recuadro de selección y el indicador de tamaño `W × H`.
   - Soltar el clic muestra la barra flotante de anotación (`#floating-toolbar`); dibujar una flecha y presionar `Ctrl + C` copia el recorte anotado al portapapeles y cierra el overlay.

3. **Cancelación segura con `Escape`**:
   - Presionar `Alt + S` y pulsar `Escape` inmediatamente sin arrastrar: la ventana de recorte se cierra al instante devolviendo el control al escritorio.

4. **Editor completo (`Ctrl + Shift + S`) y versión**:
   - Presionar `Ctrl + Shift + S`.
   - Se abre el editor maximizado mostrando `ScreenShot v1.0.0` en la barra superior (`window.electronAPI.version` cargado vía `additionalArguments`).

5. **Regeneración de ejecutable Windows (opcional tras validar)**:
   ```powershell
   pnpm dist:win
   ```
   Verificar que el nuevo `.exe` en `dist/` incluya la corrección y reemplace el binario anterior.
