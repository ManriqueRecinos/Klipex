# Notas de la Versión — ScreenShot

## Versión `1.0.0` (2026-12-03)

Primera versión estable lista para producción en **Windows 10/11 (64 bits)**, **macOS** y **Linux**.

### Novedades principales
- **Instalador profesional para Windows (`ScreenShot-Setup.exe`)**:
  - Asistente bilingüe (Español e Inglés) construido con Inno Setup 6.
  - Instalación por usuario sin requerir permisos de administrador por defecto.
  - Soporte de actualización directa sobre versiones previas, modo silencioso (`/VERYSILENT`) y desinstalación limpia.
- **Actualizaciones integradas y verificadas (`SHA-256`)**:
  - Comprobación de nuevas versiones desde el icono de la bandeja del sistema o el menú `Configuración` del editor.
  - Verificación criptográfica contra `SHA256SUMS.txt` antes de ejecutar cualquier actualización.
- **Pantalla de carga y ejecución en segundo plano**:
  - Splash screen con identidad visual al iniciar manualmente.
  - Persistencia en System Tray, bloqueo de instancia única e inicio opcional con el sistema (`--hidden`).
- **Capturas rápidas y editor vectorial en memoria**:
  - **`Alt + S` (`⌥ + S` en macOS)**: Captura por recorte con barra flotante movible y anotaciones al vuelo.
  - **`Ctrl + Shift + S` (`⌘ + Shift + S` en macOS)**: Captura de pantalla completa con soporte multimonitor.
  - Herramientas vectoriales editables: Seleccionar (`V`), Flecha, Recuadro, Lápiz, Resaltador, Texto, Numeración (`1,2,3`), Opacar/Máscara, Deshacer (`Ctrl+Z`) y Rehacer (`Ctrl+Y`).
  - Sin autoguardado invasivo: exporta solo al pulsar **Copiar (`Ctrl+C`)** o **Guardar PNG (`Ctrl+S`)**.

### Más información y código fuente
- Repositorio oficial: https://github.com/ManriqueRecinos/ScreenShot
- Descargas y sumas SHA-256: https://github.com/ManriqueRecinos/ScreenShot/releases/latest
