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

## 📋 Reglas de Especificación con SpecKit (Obligatorio)

Para contribuir con nuevas funcionalidades o cambios importantes en **Klipex**, es obligatorio tener instalado **SpecKit** y documentar el cambio antes de abrir un Pull Request.

### 1. Cómo instalar SpecKit
1. Asegúrate de tener **Python 3.11+** y [`uv`](https://docs.astral.sh/uv/) instalados.
2. Instala `specify-cli` globalmente:
   ```bash
   uv tool install specify-cli --from git+https://github.com/github/spec-kit.git
   ```
3. Verifica la instalación:
   ```bash
   specify check
   ```

### 2. Carpeta exclusiva para contribuciones (`specs-contributing/`)
- **No modifiques ni crees archivos en `specs/`** (esa carpeta es exclusiva para el mantenedor principal; los PRs externos que la modifiquen serán bloqueados automáticamente por CI).
- Guarda todos tus documentos (`spec.md`, `plan.md`, `tasks.md`, etc.) dentro de **`specs-contributing/<nombre-del-cambio>/`**.

### 3. Configurar la ruta antes de usar SpecKit
Antes de ejecutar `/speckit-specify`, `/speckit-plan` o `/speckit-tasks`, define la variable de entorno en tu terminal:

- **Windows (PowerShell):**
  ```powershell
  $env:SPECIFY_FEATURE_DIRECTORY = "specs-contributing/<nombre-del-cambio>"
  ```
- **macOS / Linux (Bash / Zsh):**
  ```bash
  export SPECIFY_FEATURE_DIRECTORY="specs-contributing/<nombre-del-cambio>"
  ```

> **Tip:** Si usas un agente de IA compatible en este repositorio, la skill `.agents/skills/klipex-contributing-specs/SKILL.md` ya le indica automáticamente que guarde tus documentos en `specs-contributing/`.
