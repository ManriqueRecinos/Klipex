# Contributing to ScreenShot

¡Gracias por querer contribuir a **ScreenShot**!

## Pasos para contribuir (Fork & Pull Request)

1. Haz un **Fork** de este repositorio en GitHub.
2. Clona tu fork localmente:
   ```bash
   git clone https://github.com/<tu-usuario>/ScreenShot.git
   cd ScreenShot
   ```
3. Crea una rama descriptiva para tu cambio:
   ```bash
   git checkout -b feat/mi-mejora
   ```
4. Instala las dependencias con **pnpm**:
   ```bash
   pnpm install
   ```
5. Prueba la aplicación localmente:
   ```bash
   pnpm start
   ```
6. Verifica que no haya errores de sintaxis antes de subir:
   ```bash
   node --check src/main.js src/preload.js src/editor.js
   ```
7. Haz commit y push a tu fork:
   ```bash
   git add .
   git commit -m "feat: descripción breve de tu mejora"
   git push origin feat/mi-mejora
   ```
8. Abre un **Pull Request** hacia la rama `main` explicando qué cambia tu PR.

## Reglas de seguridad
- Mantén `contextIsolation: true` y `nodeIntegration: false` en cualquier nueva ventana `BrowserWindow`.
- Expón únicamente los canales IPC necesarios en `src/preload.js` usando `contextBridge`.
- No incluyas credenciales, tokens ni archivos binarios innecesarios.

## Reglas de Especificación con SpecKit (Obligatorio)

Para contribuir con nuevas funcionalidades o cambios importantes en Klipex, **es obligatorio tener instalado SpecKit** y documentar el cambio antes de abrir un Pull Request:

1. **Carpeta exclusiva para contribuciones (`specs-contributing/`)**:
   - Los contribuidores externos **no deben** escribir en `specs/` (reservada para el núcleo del proyecto).
   - Todos los documentos de especificación (`spec.md`, `plan.md`, `tasks.md`, etc.) deben guardarse en `specs-contributing/<nombre-del-cambio>/`.
2. **Uso con SpecKit**:
   - Define la variable de entorno `SPECIFY_FEATURE_DIRECTORY="specs-contributing/<nombre-del-cambio>"` antes de ejecutar `/speckit-specify`, `/speckit-plan` o `/speckit-tasks`.
   - También puedes apoyarte en la skill del repositorio `.agents/skills/klipex-contributing-specs/SKILL.md`, que instruye automáticamente a SpecKit para usar `specs-contributing/`.
