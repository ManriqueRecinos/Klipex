# Implementation Plan: Klipex v1.0.1 — Numeración Inteligente, Lupa/Zoom y Favicon Web

**Branch**: `006-v101-zoom-step-favicon` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Implementar las mejoras de usabilidad de **Klipex `v1.0.1`**: (1) reutilización automática del menor número disponible al eliminar pasos `1, 2, 3...` en `crop.html` y `editor.js`, (2) herramienta de **Lupa** en la barra flotante de `Alt + S` (`crop.html`) para anotar detalles con precisión, (3) zoom continuo (`0.25x`–`5.0x`) con `Ctrl + scroll` anclado exactamente al cursor y desplazamiento lateral con `Shift + scroll` en el editor completo (`Ctrl + Shift + S`), y (4) generación de `docs/favicon.png` recortado para que el icono de la pestaña web luzca grande y nítido.

## Technical Context

**Language/Version**: JavaScript (ES2022 DOM / Electron `^42.11.18`), HTML5 Canvas, CSS3  
**Primary Dependencies**: Electron, Lucide Icons local (`src/vendor/lucide.min.js`)  
**Target Platform**: Windows 10/11, macOS, Linux + Web (`docs/`)  
**Scale/Scope**: `src/crop.html`, `src/editor.js`, `src/editor.css`, `scripts/generate-ico.js`, `docs/favicon.png`, `docs/index.html`, `package.json`, `README.md`, `RELEASE_NOTES.md`

## Constitution Check

- **PASS**: Cero dependencias nuevas, 100% compatible con `CSP` y *Electron Fuses*.

## Project Structure

```text
specs/006-v101-zoom-step-favicon/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── tasks.md
└── contracts/
    └── zoom-and-step.md
```
