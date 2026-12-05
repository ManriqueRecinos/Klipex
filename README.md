<p align="center">
  <img src="src/assets/logo.png" alt="Klipex" width="112" />
</p>

<h1 align="center">Klipex</h1>

<p align="center">
  <b>Captura, anota, graba y pega.</b> Capturas de pantalla y video en segundo plano, ligeras y sin telemetría.<br/>
  Windows 10/11 · macOS · Linux
</p>

<p align="center">
  <a href="https://github.com/ManriqueRecinos/Klipex/releases/latest"><img alt="Última versión" src="https://img.shields.io/github/v/release/ManriqueRecinos/Klipex?label=versi%C3%B3n&color=4f46e5"></a>
  <a href="https://github.com/ManriqueRecinos/Klipex/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/ManriqueRecinos/Klipex/actions/workflows/ci.yml/badge.svg?branch=dev"></a>
  <a href="LICENSE"><img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-green"></a>
  <a href="https://tauri.app"><img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-24c8db"></a>
</p>

---

## Índice
- [Descarga](#descarga)
- [Características](#características)
- [Atajos de teclado](#atajos-de-teclado)
- [Privacidad](#privacidad)
- [Desarrollo](#desarrollo)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Publicar una versión](#publicar-una-versión)
- [Code signing policy](#code-signing-policy)
- [Contribuir, seguridad y licencia](#contribuir-seguridad-y-licencia)

## Descarga

Desde el **[sitio de descargas](https://manriquerecinos.github.io/Klipex/)** o directamente desde [GitHub Releases](https://github.com/ManriqueRecinos/Klipex/releases/latest):

| Plataforma | Archivo | Notas |
| :--- | :--- | :--- |
| **Windows 10/11 x64** (recomendado) | [Klipex-Setup.exe](https://github.com/ManriqueRecinos/Klipex/releases/latest/download/Klipex-Setup.exe) | Instalación por usuario, sin permisos de administrador. Se actualiza sola. |
| **Windows 10/11 x64** (portable) | [Klipex-Portable.exe](https://github.com/ManriqueRecinos/Klipex/releases/latest/download/Klipex-Portable.exe) | Un solo ejecutable, sin instalar. También se actualiza. |
| **macOS** (Apple Silicon e Intel) | [Klipex-macOS-universal.dmg](https://github.com/ManriqueRecinos/Klipex/releases/latest/download/Klipex-macOS-universal.dmg) | Imagen universal. |
| **Linux x86_64** | [Klipex-Linux-x86_64.AppImage](https://github.com/ManriqueRecinos/Klipex/releases/latest/download/Klipex-Linux-x86_64.AppImage) | `chmod +x` y ejecutar. |
| **Sumas SHA-256** | [SHA256SUMS.txt](https://github.com/ManriqueRecinos/Klipex/releases/latest/download/SHA256SUMS.txt) | Hash de cada archivo publicado. |

> [!NOTE]
> Mientras el instalador no esté firmado, Windows SmartScreen puede mostrar *"Windows protegió su PC"*: pulsa **Más información → Ejecutar de todas formas**. Klipex usa WebView2, que ya viene con Windows 10/11.

**Instalación silenciosa** (queda en `%LOCALAPPDATA%\Klipex`):
```powershell
.\Klipex-Setup.exe /S
```

**Comprobar la descarga** contra `SHA256SUMS.txt`:
```powershell
Get-FileHash .\Klipex-Setup.exe -Algorithm SHA256   # Windows
```
```bash
shasum -a 256 Klipex-*                              # macOS / Linux
```

## Características

| | |
| :--- | :--- |
| ✂️ **Recorte** | Selecciona una zona y anótala ahí mismo, con una barra flotante movible. Copia, guarda o envía al editor. |
| 🖥️ **Pantalla completa** | Captura todo el escritorio, con selector visual si tienes varios monitores. |
| 🎨 **Editor vectorial** | Selección, flecha, recuadro, lápiz, resaltador, texto **multilínea**, numeración y máscara. Mover, redimensionar, color, grosor, deshacer y rehacer. |
| 🔤 **OCR** | Extrae el texto de una captura y cópialo (Windows, motor del sistema, sin conexión). |
| 🎬 **Video** | Graba la pantalla o una zona en MP4 (H.264) con audio del sistema, pausa, cuenta atrás y editor para recortar y exportar (Windows). |
| 🗂️ **Cola de capturas** | Guarda varias capturas y vuelve a ellas cuando quieras. |
| 📌 **Barra lateral** | Siempre a mano en el borde de la pantalla; se contrae en un botón que se abre al pasar el ratón. |
| 🔄 **Actualizaciones firmadas** | Manifiesto firmado con Ed25519 y verificación SHA-256. Si tienes la versión anterior, solo se descarga un **parche delta** con los cambios. |
| 🪶 **Ligera** | Hecha con Tauri 2 y Rust: un ejecutable de pocos MB, instancia única, bandeja del sistema e inicio opcional con el sistema. |
| 🌐 **Idiomas** | Español, inglés, portugués y alemán. |

## Atajos de teclado

| Acción | Windows / Linux | macOS |
| :--- | :--- | :--- |
| Recorte | `Alt + S` | `⌥ + S` |
| Pantalla completa | `Ctrl + Shift + S` | `⌘ + Shift + S` |
| Copiar / Guardar PNG | `Ctrl + C` / `Ctrl + S` | `⌘ + C` / `⌘ + S` |
| Deshacer / Rehacer | `Ctrl + Z` / `Ctrl + Y` | `⌘ + Z` / `⌘ + Y` |
| Salto de línea en un texto | `Ctrl + Enter` o `Shift + Enter` | igual |
| Grabación: iniciar / pausa / detener / cancelar | `F9` / `F10` / `F11` / `Esc` | igual |

Los atajos globales se cambian en **Ajustes**.

## Privacidad

Klipex **no recoge ni envía datos**: no hay telemetría, analítica ni cuentas.

- Las capturas y videos solo se guardan donde tú decides (o en la cola local de la app).
- La única conexión de red es la **búsqueda de actualizaciones**, desactivada por defecto o lanzada a mano: consulta la API pública de GitHub de este repositorio y descarga los archivos de sus releases por HTTPS.
- El **reporte de errores** genera los archivos en `Documentos/Klipex/Reportes` y abre tu cliente de correo; nada se envía sin que tú lo hagas.

## Desarrollo

Requisitos: **Rust** estable, **Node.js 22+** y **pnpm**. En Linux, las bibliotecas de WebKitGTK que instala [`release.yml`](.github/workflows/release.yml).

```bash
git clone https://github.com/ManriqueRecinos/Klipex.git
cd Klipex
pnpm dev          # abre la app en modo desarrollo
pnpm test         # tests de las vistas (node --test)
pnpm test:rust    # tests de Rust: actualizador, delta, ajustes, cola, video, reportes
pnpm build        # instalador en src-tauri/target/release/bundle/
```

Más detalle (depuración de las vistas, probar un delta en local) en [specs/012-tauri-migration/quickstart.md](specs/012-tauri-migration/quickstart.md).

## Estructura del proyecto

```
src/                 Vistas en HTML, CSS y JavaScript sin empaquetador
├─ assets/           Logo e iconos
├─ shared/           Código común de las vistas: i18n, traducciones (locales/), texto multilínea, OCR
└─ toolbar/ editor/ crop/ settings/ video-*/ update/ …   Una carpeta por ventana
src-tauri/           Proceso principal en Rust
├─ src/app/          Estado, ventanas, barra, bandeja, ajustes, IPC
├─ src/features/     Captura, grabación y actualizador
├─ src/core/         Lógica sin interfaz y con tests: update, video, store, bug, native
├─ capabilities/     Permisos de cada ventana
└─ tauri.conf.json   Ventanas, CSP e instalador
scripts/             Preparación de vistas, firma del manifiesto, delta y notas de versión
tests/               Tests de las vistas
specs/               Especificaciones (SpecKit) de cada cambio
.github/workflows/   CI y publicación de releases
```

## Publicar una versión

1. Sube `version` en `package.json` (Tauri la toma de ahí) y añade la entrada en [RELEASE_NOTES.md](RELEASE_NOTES.md).
2. Haz commit en `dev` y sube la etiqueta: `git tag vX.Y.Z && git push origin vX.Y.Z`.
3. La CI compila Windows, macOS y Linux, genera el delta desde la release anterior, firma `latest.json`, escribe `SHA256SUMS.txt` y publica la release.

## Code signing policy

> Free code signing on Windows will be provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org) *(application pending)*.

- **Builds**: every released binary is built from this public repository by GitHub Actions ([`release.yml`](.github/workflows/release.yml)) from a `vX.Y.Z` tag. No binaries are uploaded by hand.
- **Team roles**
  - Committers and reviewers: [ManriqueRecinos](https://github.com/ManriqueRecinos)
  - Approvers: [ManriqueRecinos](https://github.com/ManriqueRecinos)
- **Privacy**: this program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. The only automatic connection is the optional update check against this repository's GitHub releases (see [Privacidad](#privacidad)).

## Contribuir, seguridad y licencia

- [CONTRIBUTING.md](CONTRIBUTING.md): cómo preparar el entorno y abrir un PR.
- [SECURITY.md](SECURITY.md): arquitectura de seguridad y cómo reportar vulnerabilidades.
- [RELEASE_NOTES.md](RELEASE_NOTES.md): historial de cambios.
- [docs/SIGNPATH.md](docs/SIGNPATH.md): plan de firma de código.
- Licencia [MIT](LICENSE) © 2026 Manrique Recinos.
