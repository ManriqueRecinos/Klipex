# Contribuir a Klipex

¡Gracias por tu interés! Esta guía explica cómo preparar el entorno, qué reglas seguir y cómo abrir un Pull Request.

## Índice
1. [Requisitos](#1-requisitos)
2. [Preparar el entorno](#2-preparar-el-entorno)
3. [Flujo de trabajo](#3-flujo-de-trabajo)
4. [Antes de abrir el PR](#4-antes-de-abrir-el-pr)
5. [Estilo de código](#5-estilo-de-código)
6. [Reglas de seguridad](#6-reglas-de-seguridad)
7. [Especificaciones con SpecKit](#7-especificaciones-con-speckit-obligatorio)

## 1. Requisitos
- **Rust** estable (`rustup`). En Windows sirve el toolchain MSVC (Visual Studio Build Tools) o GNU (MinGW con `dlltool` en el `PATH`).
- **Node.js 22+** y **pnpm**.
- **Linux**: `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libpipewire-0.3-dev` (lista completa en [`release.yml`](.github/workflows/release.yml)).
- **Tauri CLI**: `cargo install tauri-cli --version "^2"`.

## 2. Preparar el entorno
```bash
git clone https://github.com/<tu-usuario>/Klipex.git
cd Klipex
git checkout dev
pnpm dev
```
`pnpm dev` copia las vistas de `src/` a `tauri-dist/` y abre la app. Para inspeccionar las vistas en Windows:
```powershell
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9333"
pnpm dev
```
y abre `http://localhost:9333` en Chrome o Edge.

## 3. Flujo de trabajo
1. Haz un **fork** y crea una rama desde `dev`: `git checkout -b feat/mi-mejora dev`.
2. Usa commits del tipo [Conventional Commits](https://www.conventionalcommits.org/es/): `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `ci:`.
3. Abre el Pull Request **hacia `dev`** (no hacia `main`) y rellena la plantilla.
4. Un mantenedor revisa y aprueba cada PR antes de fusionarlo. Las releases solo se publican desde etiquetas creadas por el mantenedor.

## 4. Antes de abrir el PR
Todo esto lo ejecuta también la CI:
```bash
pnpm test                                        # vistas
pnpm test:rust                                   # Rust
cd src-tauri && cargo clippy --all-targets -- -D warnings
```
Si cambias algo visible, pruébalo con el instalador (`pnpm build`) y añade capturas al PR.

## 5. Estilo de código
- **Rust** por capas: `app/` (ventanas, bandeja, IPC), `features/` (flujos completos), `core/` (lógica pura con tests). La lógica nueva va en `core/` con su test.
- Visibilidad mínima: `pub(crate)` solo si otro módulo lo necesita.
- **Vistas** en HTML, CSS y JavaScript sin empaquetador ni dependencias nuevas. El código común va en `src/shared/`.
- Textos visibles siempre traducidos en `src/shared/locales/` (los cuatro idiomas).
- Comentarios breves que expliquen el *porqué*, no el *qué*.

## 6. Reglas de seguridad
- **IPC**: cada canal nuevo en `src-tauri/src/app/ipc.rs` debe validar tipos y tamaños de sus argumentos y limitar con `require_from` las ventanas que pueden usarlo.
- **Capabilities**: no amplíes `src-tauri/capabilities/default.json` sin justificarlo en el PR.
- **CSP**: no relajes la política de `tauri.conf.json`; nada de scripts remotos, `eval` ni scripts en línea.
- **Archivos**: las vistas nunca reciben rutas del sistema; usa ids opacos como el protocolo `klipex-media`.
- **Red**: Klipex no envía datos. No añadas telemetría, analítica ni conexiones nuevas.
- **Dependencias**: cada crate o archivo de terceros nuevo debe tener licencia compatible con MIT y justificarse en el PR.
- No subas credenciales, claves, binarios ni archivos generados (`tauri-dist/`, `target/`).

Las vulnerabilidades se reportan en privado según [SECURITY.md](SECURITY.md), nunca en un issue público.

## 7. Especificaciones con SpecKit (obligatorio)
Las funcionalidades nuevas y los cambios importantes se documentan con [SpecKit](https://github.com/github/spec-kit) antes del PR.

**Instalar** (requiere Python 3.11+ y [`uv`](https://docs.astral.sh/uv/)):
```bash
uv tool install specify-cli --from git+https://github.com/github/spec-kit.git
specify check
```

**Dónde guardar tus documentos**
- `specs/` es exclusiva del mantenedor; la CI bloquea los PRs externos que la modifiquen.
- Guarda `spec.md`, `plan.md`, `tasks.md`… en **`specs-contributing/<nombre-del-cambio>/`**.

Antes de `/speckit-specify`, `/speckit-plan` o `/speckit-tasks`, indica la carpeta:
```powershell
$env:SPECIFY_FEATURE_DIRECTORY = "specs-contributing/<nombre-del-cambio>"   # PowerShell
```
```bash
export SPECIFY_FEATURE_DIRECTORY="specs-contributing/<nombre-del-cambio>"   # Bash / Zsh
```

> Si usas un agente de IA, la skill `.agents/skills/klipex-contributing-specs/SKILL.md` ya le indica que use `specs-contributing/`.

Al contribuir aceptas que tu aporte se publique bajo la [licencia MIT](LICENSE).
