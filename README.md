<img src="assets/logo.png" alt="ScreenShot Logo" width="96" align="left" />

# ScreenShot `v1.0.0`

Aplicación de escritorio open-source para capturas de pantalla rápidas en segundo plano y anotaciones vectoriales en **Windows, macOS y Linux**.

<br clear="left" />

---

## Descarga e Instalación Directa

Descarga el instalador todo-en-uno para tu sistema operativo (o visita el **[Sitio Web de Descarga](https://manriquerecinos.github.io/ScreenShot/)**):

| Plataforma | Instalador / Paquete | Descripción |
|------------|----------------------|-------------|
| **Windows (Recomendado)** | [**ScreenShot-Setup.exe**](https://github.com/ManriqueRecinos/ScreenShot/releases/latest/download/ScreenShot-Setup.exe) | Instalador con asistente, accesos directos y ejecución en segundo plano |
| **Windows (Portable)** | [**ScreenShot-Portable.exe**](https://github.com/ManriqueRecinos/ScreenShot/releases/latest/download/ScreenShot-Portable.exe) | Ejecutable único sin instalación |
| **macOS (Apple Silicon)** | [**ScreenShot-macOS-arm64.dmg**](https://github.com/ManriqueRecinos/ScreenShot/releases/latest/download/ScreenShot-macOS-arm64.dmg) | Instalador nativo `.dmg` para chips M1/M2/M3/M4 |
| **macOS (Intel)** | [**ScreenShot-macOS-x64.dmg**](https://github.com/ManriqueRecinos/ScreenShot/releases/latest/download/ScreenShot-macOS-x64.dmg) | Instalador nativo `.dmg` para procesadores Intel |
| **Linux (x86_64)** | [**ScreenShot-Linux-x86_64.AppImage**](https://github.com/ManriqueRecinos/ScreenShot/releases/latest/download/ScreenShot-Linux-x86_64.AppImage) | Paquete universal AppImage |

También puedes ver todas las versiones en [**GitHub Releases**](https://github.com/ManriqueRecinos/ScreenShot/releases/latest).

---

## Características principales

- **Pantalla de carga e identidad nativa**: Inicio limpio con logo oficial y barra flotante minimalista.
- **Ejecución real en segundo plano (System Tray)**:
  - Bloqueo de instancia única (sin duplicados ni conflictos de caché).
  - Permanece activa en la bandeja del sistema aunque cierres todas las ventanas.
  - Opción **Iniciar con el sistema** desde el icono de la bandeja para tener tus atajos listos al encender tu PC.
- **Captura por recorte (`Alt + S` / `⌥ + S`)**: Selecciona cualquier área (incluyendo la barra de tareas) y anota directamente sobre el recorte con una barra flotante movible (`⋮⋮`).
- **Captura de pantalla completa (`Ctrl + Shift + S` / `⌘ + Shift + S`)**: Captura toda la pantalla (con selector visual si tienes múltiples monitores).
- **Editor vectorial completo**:
  - Herramientas: **Seleccionar (`V`)**, **Flecha**, **Recuadro**, **Lápiz**, **Resaltador**, **Texto**, **Numeración (`1,2,3`)** y **Opacar / Máscara**.
  - Mueve, redimensiona, cambia color/grosor, edita textos con doble clic o elimina (`Delete`/`Backspace`).
  - **Deshacer (`Ctrl/⌘ + Z`)** y **Rehacer (`Ctrl/⌘ + Y`)**.
- **Sin autoguardado**: Las capturas se mantienen solo en memoria hasta que haces clic en **Copiar (`Ctrl/⌘ + C`)** o **Guardar PNG (`Ctrl/⌘ + S`)**.

## Instalación para desarrollo

Requiere **Node.js 18+** y **pnpm 9+**:

```bash
git clone https://github.com/ManriqueRecinos/ScreenShot.git
cd ScreenShot
pnpm install
pnpm start
```

## Generar instaladores localmente

```bash
pnpm dist:win   # Genera dist/ScreenShot-Setup.exe y dist/ScreenShot-Portable.exe
pnpm dist:mac   # Genera .dmg y .zip para arm64 y x64
pnpm dist       # Plataforma actual
```

## Contribuir y Seguridad

- Lee [CONTRIBUTING.md](CONTRIBUTING.md) para ver cómo hacer un Fork y enviar un Pull Request.
- Lee [SECURITY.md](SECURITY.md) para reportar vulnerabilidades.
- Licencia: [MIT](LICENSE).
