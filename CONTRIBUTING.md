# Contributing to ScreenShot

¡Gracias por querer contribuir a **ScreenShot**!

## Flujo de trabajo (Fork & Pull Request)

1. Haz un **Fork** del repositorio.
2. Crea una rama para tu cambio: `git checkout -b feat/mi-mejora`
3. Instala dependencias con `pnpm install`.
4. Verifica que no haya errores de sintaxis:
   ```bash
   node --check src/main.js src/preload.js src/editor.js
   ```
5. Haz commit de tus cambios y abre un **Pull Request** hacia `main`.

## Reglas de seguridad
- Mantén `contextIsolation: true` y `nodeIntegration: false` en cualquier nueva ventana.
- Expón únicamente los canales IPC necesarios en `src/preload.js`.
- No incluyas credenciales, tokens ni archivos binarios innecesarios.
