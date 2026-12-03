<p align="center">
  <img src="assets/logo.png" alt="ScreenShot Logo" width="120" />
</p>

<h1 align="center">ScreenShot</h1>

<p align="center">
  Aplicación de escritorio open-source estilo <strong>ScreenRec</strong> para capturas de pantalla rápidas y anotaciones vectoriales en <strong>Windows, macOS y Linux</strong>.
</p>

---

## Características principales

- **Barra flotante minimalista**: Siempre visible y minimizable a segundo plano (System Tray / barra superior).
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

## Generar ejecutables

```bash
pnpm dist:win   # Windows (.exe portable e instalador NSIS)
pnpm dist:mac   # macOS (.dmg y .zip para arm64 y x64)
pnpm dist       # Plataforma actual
```

## Descarga directa

Puedes descargar los ejecutables listos para usar desde la sección de [Releases](https://github.com/ManriqueRecinos/ScreenShot/releases).

## Contribuir y Seguridad

- Lee [CONTRIBUTING.md](CONTRIBUTING.md) para ver cómo hacer un Fork y enviar un Pull Request.
- Lee [SECURITY.md](SECURITY.md) para reportar vulnerabilidades.
- Licencia: [MIT](LICENSE).
