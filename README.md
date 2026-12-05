<img src="assets/logo.png" alt="Klipex Logo" width="96" align="left" />

# Klipex `v1.0.0` | Captura, edita y pega

Aplicación de escritorio open-source para capturas de pantalla rápidas en segundo plano y anotaciones vectoriales en **Windows 10/11 (64 bits), macOS y Linux**.

<br clear="left" />

---

## Descarga e Instalación

Visita el **[Sitio Web de Descarga](https://manriquerecinos.github.io/Klipex/)** o descarga directamente desde GitHub Releases (solo por HTTPS):

| Plataforma | Instalador / Archivo | Descripción |
|------------|----------------------|-------------|
| **Windows 10/11 x64 (Recomendado)** | [**Klipex-Setup.exe**](https://github.com/ManriqueRecinos/Klipex/releases/latest/download/Klipex-Setup.exe) | Instalador por usuario (sin permisos de administrador), con desinstalador y actualización automática |
| **Windows 10/11 x64 (Portable)** | [**Klipex-Portable.exe**](https://github.com/ManriqueRecinos/Klipex/releases/latest/download/Klipex-Portable.exe) | Ejecutable único sin instalación; también se actualiza solo |
| **macOS (Apple Silicon e Intel)** | [**Klipex-macOS-universal.dmg**](https://github.com/ManriqueRecinos/Klipex/releases/latest/download/Klipex-macOS-universal.dmg) | Imagen `.dmg` universal |
| **Linux (x86_64)** | [**Klipex-Linux-x86_64.AppImage**](https://github.com/ManriqueRecinos/Klipex/releases/latest/download/Klipex-Linux-x86_64.AppImage) | Paquete universal AppImage |
| **Sumas SHA-256** | [**SHA256SUMS.txt**](https://github.com/ManriqueRecinos/Klipex/releases/latest/download/SHA256SUMS.txt) | Hashes criptográficos de todos los archivos publicados |

### Cómo instalar en Windows
1. Descarga `Klipex-Setup.exe` y ejecútalo.
2. **Aviso sobre Windows SmartScreen**: mientras no haya firma de código, Windows puede mostrar *"Windows protegió su PC"*. Haz clic en **Más información → Ejecutar de todas formas**.
3. Klipex usa WebView2, incluido en Windows 10/11 (si falta, el instalador lo descarga).

### Instalación silenciosa
```powershell
.Klipex-Setup.exe /S
```

### Verificación de integridad (SHA-256)
Antes de instalar, puedes comprobar que el archivo descargado coincide exactamente con el publicado en `SHA256SUMS.txt`:

```powershell
# En Windows (PowerShell):
Get-FileHash .\Klipex-Setup.exe -Algorithm SHA256

# En macOS / Linux:
shasum -a 256 Klipex-*
```

---

## Características principales

- **Actualizaciones integradas y seguras**: desde la bandeja (`Buscar actualizaciones…`) o la configuración. El manifiesto está firmado con Ed25519 y cada descarga se comprueba por tamaño y `SHA-256`. Si tienes la versión anterior solo se descarga un parche delta con los cambios; si no, el instalador o el ejecutable completo.
- **Pantalla de carga y ejecución real en segundo plano (System Tray)**:
  - Bloqueo de instancia única, persistencia en bandeja del sistema e inicio opcional con Windows/macOS (`Iniciar con el sistema`).
- **Captura por recorte (`Alt + S` / `⌥ + S`)**: Selecciona cualquier área y anota directamente sobre el recorte con una barra flotante movible (`⋮⋮`).
- **Captura de pantalla completa (`Ctrl + Shift + S` / `⌘ + Shift + S`)**: Captura toda la pantalla (con selector visual si tienes múltiples monitores).
- **Editor vectorial completo en memoria**:
  - Herramientas: **Seleccionar (`V`)**, **Flecha**, **Recuadro**, **Lápiz**, **Resaltador**, **Texto**, **Numeración (`1,2,3`)** y **Opacar / Máscara**.
  - Mueve, redimensiona, cambia color/grosor, edita textos con doble clic, o usa **Deshacer (`Ctrl/⌘ + Z`)** y **Rehacer (`Ctrl/⌘ + Y`)**.
  - Sin autoguardado ni telemetría: exporta solo al hacer clic en **Copiar (`Ctrl/⌘ + C`)** o **Guardar PNG (`Ctrl/⌘ + S`)**.

---

## Desarrollo y compilación local

Klipex está hecho con [Tauri 2](https://tauri.app): el proceso principal en Rust (`src-tauri/`) y las vistas en HTML/JS sin empaquetador (`src/renderer/`). Requiere **Rust** (estable), **Node.js 22+** y, en Linux, las bibliotecas de WebKitGTK (ver `.github/workflows/release.yml`).

```bash
git clone https://github.com/ManriqueRecinos/Klipex.git
cd Klipex
pnpm dev          # abre la app en modo desarrollo
pnpm test         # tests de las vistas
pnpm test:rust    # tests de Rust (actualizador, delta, ajustes, cola, video…)
pnpm build        # instalador de la plataforma actual en src-tauri/target/release/bundle
```

### Publicar una versión
1. Sube la versión en `package.json` (Tauri la toma de ahí).
2. Crea y sube la etiqueta `vX.Y.Z`. La CI compila Windows, macOS y Linux, genera el parche delta desde la release anterior, firma `latest.json` y publica la release.

## Firma Digital, Contribuir y Seguridad

- Lee [docs/SIGNPATH.md](docs/SIGNPATH.md) para configurar la firma digital gratuita con SignPath Foundation.
- Lee [RELEASE_NOTES.md](RELEASE_NOTES.md) para el historial de cambios.
- Lee [CONTRIBUTING.md](CONTRIBUTING.md) y [SECURITY.md](SECURITY.md).
- Licencia: [MIT](LICENSE).
