#!/usr/bin/env node
'use strict';

/**
 * Notas de la release de GitHub. Uso: node scripts/release-notes.js vX.Y.Z
 * Incluye la sección de esa versión de RELEASE_NOTES.md (lo que también ve la ventana de
 * actualización de Klipex) seguida de las descargas por plataforma.
 */
const fs = require('fs');
const path = require('path');

const tag = process.argv[2] || '';
const version = tag.replace(/^v/, '');
const tick = (s) => `\`${s}\``;

/** Texto de "## Versión `X.Y.Z`" hasta la siguiente versión, sin el propio título. */
function versionSection(markdown, v) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith('## ') && l.includes(`\`${v}\``));
  if (start === -1) return '';
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => l.startsWith('## '));
  return (end === -1 ? rest : rest.slice(0, end)).join('\n').trim();
}

const notes = versionSection(fs.readFileSync(path.join(__dirname, '..', 'RELEASE_NOTES.md'), 'utf8'), version);

console.log([
  `## Klipex ${tick(tag)}`,
  '',
  notes || 'Captura, anota y graba tu pantalla. Instalador de pocos MB.',
  '',
  '### Descargas',
  '',
  '| Plataforma | Archivo |',
  '| :--- | :--- |',
  `| **Windows x64** (instalador) | ${tick('Klipex-Setup.exe')} |`,
  `| **Windows x64** (portable) | ${tick('Klipex-Portable.exe')} |`,
  `| **macOS** (Apple Silicon e Intel) | ${tick('Klipex-macOS-universal.dmg')} |`,
  `| **Linux x86_64** | ${tick('Klipex-Linux-x86_64.AppImage')} |`,
  '',
  '> [!NOTE]',
  '> Grabación de video, audio del sistema, OCR y actualización automática: por ahora solo en Windows.',
  '> Windows necesita WebView2 (incluido en Windows 10/11; el instalador lo descarga si falta).',
  '',
  '> [!TIP]',
  '> Si Windows SmartScreen o macOS Gatekeeper avisan (app sin firmar): Windows → **Más información → Ejecutar de todas formas**; macOS → clic derecho → **Abrir**.'
].join('\n'));
