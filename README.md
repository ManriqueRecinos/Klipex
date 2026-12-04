<img src="assets/logo.png" alt="ScreenShot Logo" width="96" align="left" />

# Klipex `v1.0.0` | Captura, edita y pega

Aplicación de escritorio open-source para capturas de pantalla rápidas en segundo plano y anotaciones vectoriales en **Windows 10/11 (64 bits), macOS y Linux**.

<br clear="left" />

---

## Descarga e Instalación

Visita el **[Sitio Web de Descarga](https://manriquerecinos.github.io/Klipex-Captura-edita-y-pega./)** o descarga directamente desde GitHub Releases (solo por HTTPS):

| Plataforma | Instalador / Archivo | Descripción |
|------------|----------------------|-------------|
| **Windows 10/11 x64 (Recomendado)** | [**Klipex-Setup.exe**](https://github.com/ManriqueRecinos/Klipex-Captura-edita-y-pega./releases/latest/download/Klipex-Setup.exe) | Instalador **Inno Setup** (Español / Inglés) por usuario sin Admin, con rollback y desinstalador |
| **Windows 10/11 x64 (Portable)** | [**Klipex-Portable.exe**](https://github.com/ManriqueRecinos/Klipex-Captura-edita-y-pega./releases/latest/download/Klipex-Portable.exe) | Ejecutable único autónomo sin instalación |
| **macOS (Apple Silicon)** | [**Klipex-macOS-arm64.dmg**](https://github.com/ManriqueRecinos/Klipex-Captura-edita-y-pega./releases/latest/download/Klipex-macOS-arm64.dmg) | Instalador `.dmg` para chips M1 / M2 / M3 / M4 |
| **macOS (Intel)** | [**Klipex-macOS-x64.dmg**](https://github.com/ManriqueRecinos/Klipex-Captura-edita-y-pega./releases/latest/download/Klipex-macOS-x64.dmg) | Instalador `.dmg` para procesadores Intel |
| **Linux (x86_64)** | [**Klipex-Linux-x86_64.AppImage**](https://github.com/ManriqueRecinos/Klipex-Captura-edita-y-pega./releases/latest/download/Klipex-Linux-x86_64.AppImage) | Paquete universal AppImage |
| **Sumas SHA-256** | [**SHA256SUMS.txt**](https://github.com/ManriqueRecinos/Klipex-Captura-edita-y-pega./releases/latest/download/SHA256SUMS.txt) | Hashes criptográficos de todos los archivos publicados |

### Cómo instalar en Windows
1. Descarga `ScreenShot-Setup.exe` y ejecútalo.
2. **Aviso sobre Windows SmartScreen**: Mientras se tramita el certificado gratuito open-source con [SignPath Foundation](docs/SIGNPATH.md), Windows puede mostrar una advertencia de editor desconocido (*"Windows protegió su PC"*). Haz clic en **Más información → Ejecutar de todas formas**.
3. Sigue el asistente (Bienvenida, Licencia MIT, Carpeta destino en tu perfil de usuario sin requerir Administrador, Accesos directos y Resumen). Al finalizar podrás iniciar **ScreenShot** de inmediato.

### Instalación silenciosa (línea de comandos / despliegue automatizado)
El instalador soporta parámetros estándar de Inno Setup sin mostrar ventanas:

```powershell
# Instalación 100% silenciosa en la ruta por defecto del usuario:
.\ScreenShot-Setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART

# Instalación silenciosa eligiendo carpeta personalizada y guardando log:
.\ScreenShot-Setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /DIR="D:\Apps\ScreenShot" /LOG="C:\Temp\screenshot-install.log"
```

### Verificación de integridad (SHA-256)
Antes de instalar, puedes comprobar que el archivo descargado coincide exactamente con el publicado en `SHA256SUMS.txt`:

```powershell
# En Windows (PowerShell):
Get-FileHash .\ScreenShot-Setup.exe -Algorithm SHA256

# En macOS / Linux:
shasum -a 256 ScreenShot-*
```

---

## Características principales

- **Actualizaciones integradas y seguras**: Busca e instala nuevas versiones desde el icono de la bandeja del sistema (`Buscar actualizaciones...`) o desde el menú `Configuración` del editor, validando automáticamente el hash `SHA-256` por HTTPS antes de actualizar sin perder tu configuración.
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

Requiere **Node.js 18+**, **pnpm 9+** y (opcionalmente en Windows para empaquetar el instalador) **Inno Setup 6** (`winget install JRSoftware.InnoSetup`):

```bash
git clone https://github.com/ManriqueRecinos/ScreenShot.git
cd ScreenShot
pnpm install
pnpm start
```

### Generar instaladores
```bash
pnpm dist:win   # Genera build/icon.ico, win-unpacked, ScreenShot-Setup.exe (Inno Setup), ScreenShot-Portable.exe y SHA256SUMS.txt
pnpm dist:mac   # Genera .dmg y .zip para arm64 y x64
pnpm dist       # Plataforma actual
```

## Firma Digital, Contribuir y Seguridad

- Lee [docs/SIGNPATH.md](docs/SIGNPATH.md) para configurar la firma digital gratuita con SignPath Foundation.
- Lee [RELEASE_NOTES.md](RELEASE_NOTES.md) para el historial de cambios.
- Lee [CONTRIBUTING.md](CONTRIBUTING.md) y [SECURITY.md](SECURITY.md).
- Licencia: [MIT](LICENSE).
