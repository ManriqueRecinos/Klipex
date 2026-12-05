# Quickstart: desarrollar, probar y publicar Klipex (Tauri)

## Requisitos
- Rust estable.
  - Windows con toolchain GNU: MinGW (`dlltool`) en el `PATH`.
  - Con MSVC: Visual Studio Build Tools.
- Node.js 22+ y pnpm 12.
- Linux: `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libpipewire-0.3-dev`… (lista completa en `.github/workflows/release.yml`).

## Desarrollo
```bash
pnpm dev          # prepara tauri-dist/ y abre la app con recarga
pnpm test         # tests de las vistas (node --test)
pnpm test:rust    # tests de Rust (cargo test --lib)
```
Para inspeccionar las vistas en Windows:
```powershell
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9333"
pnpm dev
```
Después abre `http://localhost:9333` en Chrome o Edge.

## Instalador local
```bash
pnpm build        # src-tauri/target/release/bundle/nsis/Klipex_X.Y.Z_x64-setup.exe
```
- Instalación silenciosa: `Klipex_X.Y.Z_x64-setup.exe /S`. Queda en `%LOCALAPPDATA%\Klipex`.
- El portable es `src-tauri/target/release/klipex.exe`.

## Probar una actualización delta en local
1. Instala la versión A y guarda una copia de su `target/release/klipex.exe` (la base).
2. Sube la versión en `package.json` y compila B con `cargo tauri build --no-bundle`.
3. Genera el parche: `cargo run --release --example make_delta -- A.exe B.exe A-to-B.delta`.
4. Con Klipex abierto, ejecuta el test ignorado:
   ```powershell
   $env:KLIPEX_OLD="A.exe"; $env:KLIPEX_NEW="B.exe"; $env:KLIPEX_PATCH="A-to-B.delta"
   $env:KLIPEX_EXE="$env:LOCALAPPDATA\Klipex\klipex.exe"; $env:KLIPEX_PID=(Get-Process klipex).Id
   cargo test --lib actualizacion_delta_real -- --ignored
   ```
5. El test genera `%TEMP%\klipex-e2e\relaunch.ps1`. Lánzalo desacoplado (`Start-Process powershell -File …`) y cierra Klipex. Debe reabrirse en B y el registro debe mostrar la versión B.

## Publicar
1. Sube `version` en `package.json`. `tauri.conf.json` la toma de ahí.
2. Haz commit en `dev`, y después `git tag vX.Y.Z && git push origin vX.Y.Z`.
3. La CI compila Windows, Linux y macOS, genera el delta desde la release anterior, firma `latest.json` y publica la release como *latest*.
