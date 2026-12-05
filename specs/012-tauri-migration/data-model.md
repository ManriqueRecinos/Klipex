# Data Model: migración a Tauri

## AppState (`src-tauri/src/app/state.rs`)
| Campo | Tipo | Descripción |
| :--- | :--- | :--- |
| `settings` | `Mutex<store::Settings>` | Ajustes validados, persistidos en `settings.json` (datos de la app). |
| `queue` | `Mutex<store::Queue>` | Cola de capturas, un archivo por captura en `queue-cache/`. |
| `shortcuts_paused` | `Mutex<bool>` | Atajos globales en pausa mientras se edita un atajo en Ajustes. |
| `pending` | `Pending` | Mensajes para vistas que aún no han cargado (`__pull`). |
| `video` | `Mutex<recording::VideoState>` | Grabación pendiente o en curso. |
| `upd` | `Mutex<updater::UpdState>` | Fase de la ventana de actualización, release encontrada y cancelación. |

## Settings (claves relevantes)
Mismo esquema que en Electron (validado en `core/store.rs::sanitize`):
- `language`
- los atajos: `captureShortcut`, `fullScreenShortcut`, `videoScreenShortcut`, `videoRegionShortcut`
- `autoCheckUpdates`, `lastUpdateCheckAt`, `skippedVersion`
- `video { fps, quality, resolution, audio }`
- las herramientas y estilos del editor

## Archivos en disco
| Ruta | Contenido |
| :--- | :--- |
| `%APPDATA%\com.manriquerecinos.klipex\settings.json` | Ajustes |
| `…\queue-cache\*.json` | Cola de capturas |
| `…\video-cache\klipex-*.mp4` | Grabaciones antes de guardarlas (ids opacos) |
| `…\updates\` | Descargas de actualización y `relaunch.ps1` (se limpian al arrancar) |
| `Documentos\Klipex\Reportes\reporte-*` | Reportes de errores |
| `%LOCALAPPDATA%\Klipex\klipex.exe` | App instalada (NSIS por usuario) |

## Release (`core/update.rs`)
- `Release { version, notes, html_url, assets: [(nombre, url)], manifest: Option<Manifest> }`
- `Manifest { version, minimum_version, installer: FileRef, portable: FileRef, delta: Option<Delta> }`
- `FileRef { name, size, sha256 }`
- `Delta { from, from_sha256, file: FileRef }`
- `Plan = Delta { url, file, target } | Installer { url, file } | Exe { url, file }`

## Fases de la ventana de actualización
`idle → checking → (uptodate | available | error) → preparing → downloading → verifying → installing`.
Desde `downloading` se puede cancelar y volver a `available`.
