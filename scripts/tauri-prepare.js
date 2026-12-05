'use strict';

/**
 * Prepara el frontend para Tauri (beforeBuildCommand / beforeDevCommand):
 *  1. Copia src/renderer → tauri-dist/ quitando la <meta> de CSP de cada vista.
 *     La CSP la aplica Tauri desde tauri.conf.json (necesita permitir su IPC y
 *     añade hashes a sus scripts); dos políticas a la vez bloquearían el IPC.
 *  2. Extrae las claves `tray.*` de los catálogos de idioma a
 *     src-tauri/gen/tray-i18n.json para el menú de la bandeja (Rust).
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src', 'renderer');
const outDir = path.join(root, 'tauri-dist');
const CSP_META_RE = /\s*<meta http-equiv="Content-Security-Policy"[^>]*>/i;
// Vistas de video no migradas: no se empaquetan.
const SKIP = new Set(['recorder', 'video-editor', 'video-preview', 'video-region', 'countdown', 'rec-indicator', 'update']);

fs.rmSync(outDir, { recursive: true, force: true });

function copy(from, to) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (from === srcDir && SKIP.has(entry.name)) continue;
    const a = path.join(from, entry.name);
    const b = path.join(to, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(b, { recursive: true });
      copy(a, b);
    } else if (entry.name.endsWith('.html')) {
      fs.writeFileSync(b, fs.readFileSync(a, 'utf8').replace(CSP_META_RE, ''));
    } else {
      fs.copyFileSync(a, b);
    }
  }
}
fs.mkdirSync(outDir, { recursive: true });
copy(srcDir, outDir);
fs.writeFileSync(path.join(outDir, 'index.html'), '<!DOCTYPE html><meta charset="utf-8"><title>Klipex</title>');

const tray = {};
for (const lang of ['es', 'en', 'pt', 'de']) {
  const catalog = require(path.join(srcDir, 'shared', 'locales', `${lang}.js`));
  tray[lang] = Object.fromEntries(Object.entries(catalog).filter(([k]) => k.startsWith('tray.')));
}
const genDir = path.join(root, 'src-tauri', 'gen');
fs.mkdirSync(genDir, { recursive: true });
fs.writeFileSync(path.join(genDir, 'tray-i18n.json'), JSON.stringify(tray, null, 2));
console.log('[tauri-prepare] tauri-dist/ y src-tauri/gen/tray-i18n.json listos');
