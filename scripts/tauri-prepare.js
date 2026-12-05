'use strict';

/**
 * Prepara el frontend para Tauri (beforeBuildCommand / beforeDevCommand):
 *  1. Copia src/ → tauri-dist/ quitando la <meta> de CSP de cada vista: la CSP la aplica
 *     Tauri desde tauri.conf.json (con permiso para su IPC); dos políticas bloquearían el IPC.
 *  2. Extrae las claves `tray.*` y `dialogs.*` de los idiomas a src-tauri/gen/tray-i18n.json
 *     para los textos del proceso principal (bandeja y avisos nativos).
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src');
const outDir = path.join(root, 'tauri-dist');
const CSP_META_RE = /\s*<meta http-equiv="Content-Security-Policy"[^>]*>/i;

/** Copia recursiva; en los HTML elimina la CSP de la vista. */
function copy(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, entry.name);
    const b = path.join(to, entry.name);
    if (entry.isDirectory()) copy(a, b);
    else if (entry.name.endsWith('.html')) fs.writeFileSync(b, fs.readFileSync(a, 'utf8').replace(CSP_META_RE, ''));
    else fs.copyFileSync(a, b);
  }
}

fs.rmSync(outDir, { recursive: true, force: true });
copy(srcDir, outDir);
// Página raíz vacía: cada ventana abre su propia vista (toolbar/, editor/…).
fs.writeFileSync(path.join(outDir, 'index.html'), '<!DOCTYPE html><meta charset="utf-8"><title>Klipex</title>');

const texts = {};
for (const lang of ['es', 'en', 'pt', 'de']) {
  const catalog = require(path.join(srcDir, 'shared', 'locales', `${lang}.js`));
  texts[lang] = Object.fromEntries(Object.entries(catalog).filter(([k]) => k.startsWith('tray.') || k.startsWith('dialogs.')));
}
const genDir = path.join(root, 'src-tauri', 'gen');
fs.mkdirSync(genDir, { recursive: true });
fs.writeFileSync(path.join(genDir, 'tray-i18n.json'), JSON.stringify(texts, null, 2));
console.log('[tauri-prepare] tauri-dist/ y src-tauri/gen/tray-i18n.json listos');
