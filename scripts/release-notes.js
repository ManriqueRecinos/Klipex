#!/usr/bin/env node
'use strict';

/** Notas de la release de GitHub. Uso: node scripts/release-notes.js vX.Y.Z */
const tag = process.argv[2] || '';
const tick = (s) => `\`${s}\``;
console.log([
  `## Klipex ${tick(tag)}`,
  '',
  'Captura, anota y graba tu pantalla. Instalador de pocos MB.',
  '',
  '| Plataforma | Archivo |',
  '| :--- | :--- |',
  `| **Windows x64** (instalador) | ${tick('Klipex-Setup.exe')} |`,
  `| **Windows x64** (portable) | ${tick('Klipex-Portable.exe')} |`,
  `| **macOS** (Apple Silicon e Intel) | ${tick('Klipex-macOS-universal.dmg')} |`,
  `| **Linux x86_64** | ${tick('Klipex-Linux-x86_64.AppImage')} |`,
  '',
  'Klipex se actualiza solo desde **Buscar actualizaciones → Instalar versión**. Si tienes la versión anterior, solo se descargan los cambios (parche delta firmado).',
  '',
  '> [!NOTE]',
  '> Grabación de video, audio del sistema, OCR y actualización automática: por ahora solo en Windows.',
  '> Windows necesita WebView2 (incluido en Windows 10/11; el instalador lo descarga si falta).',
  '',
  '> [!TIP]',
  '> Si Windows SmartScreen o macOS Gatekeeper avisan (app sin firmar): Windows → **Más información → Ejecutar de todas formas**; macOS → clic derecho → **Abrir**.'
].join('\n'));
