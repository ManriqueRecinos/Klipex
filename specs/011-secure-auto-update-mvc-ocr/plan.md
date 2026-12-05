# Implementation Plan: 011 — Actualización segura, MVC y selector OCR

## Arquitectura

```
src/
  main/
    index.js                 composition root (único lugar que conecta dependencias)
    config/                  constants.js, paths.js (resolveInside, catálogo de vistas)
    models/                  SettingsStore + settingsSchema, CaptureQueue + QueueRepository
    services/                ScreenCapture, ImageExport, VideoFile, Ocr (+ocrResult), Shortcut
      update/                semver, UrlPolicy, HttpsClient, ManifestVerifier,
                             WindowsInstaller, UpdateService, publicKey
    views/                   WindowManager, windowOptions, TrayView, AppMenuView
    ipc/                     channels (contrato), validators, IpcRouter
    controllers/             App, Toolbar, Capture, Editor, Queue, Settings, Video, Ocr, Update
    security/                hardening (permisos, red, navegación), mediaProtocol (klipex-media://)
  preload/index.js           puente contextBridge (sandbox)
  renderer/<vista>/          index.html + JS externo, CSP estricta
  renderer/shared/           theme, i18n, vendor, ocr-selection (lógica pura), ocr-overlay (UI)
```

Principios: cada controlador registra sus canales en `IpcRouter` (remitente confiable + validadores +
ventana permitida); los servicios no conocen ventanas; los modelos no conocen Electron.

## Cadena de confianza del actualizador

1. CI compila `Klipex-Setup.exe` y ejecuta `scripts/sign-manifest.js` con `UPDATE_SIGNING_KEY`.
2. La release publica `latest.json` y `latest.json.sig` junto al instalador y `SHA256SUMS.txt`.
3. El cliente verifica la firma Ed25519 → esquema → versión = tag → > versión actual.
4. Descarga con límite de tamaño, SHA-256 en streaming, re-hash antes de ejecutar, Authenticode opcional.
5. Lanza Inno Setup silencioso con `/RELAUNCH=1`; la app sale para liberar archivos.

## Operación

- Generar claves: `node scripts/update-keys.js <ruta-fuera-del-repo>` (escribe la pública en `publicKey.js`).
- Guardar la privada: `gh secret set UPDATE_SIGNING_KEY < ruta.pem`.
- Opcional: variable `AUTHENTICODE_SIGNED=true` cuando el instalador se firme con SignPath; `UPDATE_MINIMUM_VERSION` para forzar actualizaciones críticas.
- Rotación de clave: publicar una versión firmada con la clave anterior que incluya la nueva pública.

## Pruebas
`tests/update.test.js` (firma, manipulación, downgrade, tamaño/hash, portable), `tests/ipc.test.js`,
`tests/models.test.js`, `tests/paths.test.js`, `tests/ocr.test.js`, `tests/views.test.js`, `tests/core.test.js`.
