# Implementation Plan: Migración de Electron a Tauri 2

**Branch**: `dev` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

## Summary

Sustituir el proceso principal de Electron (Node.js) por uno en Rust sobre Tauri 2, reutilizando las vistas existentes mediante un puente que emula `window.electronAPI`. Las funciones que dependían de Chromium (grabación con `MediaRecorder` y `chromeMediaSourceId`) se reimplementan de forma nativa. El actualizador se porta a Rust y se amplía con parches delta binarios.

## Technical Context

| | Antes (Electron) | Después (Tauri) |
| :--- | :--- | :--- |
| Proceso principal | Node.js, MVC en `src/main` | Rust, `src-tauri/src/{app,features,core}` |
| Vistas | `src/renderer` + preload | `src/` + `bridge.js` inyectado como initialization script |
| Motor web | Chromium incluido | WebView del sistema (WebView2 / WKWebView / WebKitGTK) |
| Grabación | `MediaRecorder` en ventana oculta | `windows-capture` (WGC + Media Foundation) + `wasapi` |
| Instalador Windows | Inno Setup (~95 MB) | NSIS de Tauri (~3,5 MB), por usuario |
| Actualización | Instalador completo | Delta bsdiff (`qbsdiff`) → instalador → exe |
| Tests | `node --test` sobre `src/main` | `cargo test` (lógica) + `node --test` (vistas) |

**Dependencias Rust principales**: `tauri` 2 (+ plugins `global-shortcut`, `dialog`, `single-instance`, `autostart`), `xcap` (capturas), `arboard` (portapapeles), `image`, `windows-capture`, `wasapi`, `ureq` (HTTPS), `ed25519-dalek`, `sha2`, `qbsdiff`, `parking_lot`.

## Arquitectura

```
src/                    Vistas HTML/JS/CSS (una carpeta por ventana) + shared/ + assets/
src-tauri/
  bridge.js             window.electronAPI sobre el IPC de Tauri
  tauri.conf.json       ventanas, CSP, bundle (NSIS, icono del instalador)
  capabilities/         permisos por ventana
  examples/make_delta.rs  generador del parche (CI)
  src/
    lib.rs              arranque: plugins, estado, protocolo, bandeja, primera ventana
    prelude.rs          importaciones comunes de app/ y features/
    app/                integración con Tauri
      state.rs          AppState (ajustes, cola, grabación, actualización)
      windows.rs        crear/enfocar/cerrar ventanas, eventos a las vistas
      toolbar.rs        barra flotante y su colocación por monitor
      settings.rs       ventana de ajustes, acciones globales y atajos
      tray.rs           menú de la bandeja
      i18n.rs           textos del proceso principal y avisos
      ipc.rs            ipc_send / ipc_invoke: validación y despacho por canal
    features/           flujos de usuario
      capture.rs        recorte, pantalla completa, selector, editor, cola, guardar PNG
      recording.rs      grabación de video, indicador, guardado y protocolo klipex-media
      updater.rs        ventana de actualización, búsqueda e instalación
    core/               lógica sin ventanas, con tests
      update.rs         manifiesto firmado, plan de descarga, delta, scripts
      video.rs          captura y codificación de video, audio, ids de video
      store.rs          ajustes validados y cola persistente
      bug.rs            reporte de errores
      native.rs         capturas, portapapeles, OCR, abrir URLs/carpetas
      time.rs           fechas UTC
scripts/                tauri-prepare, firma del manifiesto, notas de release, claves
```

**Principios aplicados**
- *Responsabilidad única*: cada módulo cubre un área; `core/` no conoce ventanas.
- *Dependencias hacia dentro*: `app` y `features` usan `core`; `core` no depende de ellos.
- *Encapsulación*: solo es `pub(crate)` lo que otro módulo usa.
- *Fallar cerrado*: cualquier fallo de firma, tamaño o hash detiene la actualización.

## Fases

1. **Base Tauri**: proyecto `src-tauri`, puente `bridge.js`, `tauri-prepare.js` (copia vistas sin CSP propia), ventanas y capabilities.
2. **Paridad de funciones**: capturas, editor, cola, OCR, ajustes, atajos, bandeja, inicio.
3. **Video nativo**: WGC + Media Foundation, ritmo constante de fotogramas, pausa, audio WASAPI, protocolo `klipex-media`, editor de video.
4. **Actualizador**: port a Rust con la misma clave Ed25519; después esquema 2 con delta y portable.
5. **Corrección en equipo real**: barra en monitor principal con escalas distintas, `window.close()` en WebView2, permisos de eventos, logo, icono del instalador.
6. **Corte de Electron**: fusión en `dev`, borrado de Electron, workflows `v*`, releases antiguas eliminadas, `v1.0.0` publicada.
7. **Orden y documentación**: capas `app/features/core`, `src/` plano, visibilidad mínima, comentarios breves, clippy limpio, este spec.

## Riesgos y decisiones
Ver [research.md](research.md).
