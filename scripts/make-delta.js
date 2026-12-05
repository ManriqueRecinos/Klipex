#!/usr/bin/env node
'use strict';

/**
 * Genera el parche delta entre la instalación de la versión anterior y la nueva.
 *
 *   node scripts/make-delta.js <dir-anterior> <dir-nuevo> <salida.bin> <desde X.Y.Z> <hasta X.Y.Z> [--max-ratio 0.6]
 *
 * Si el parche no ahorra lo suficiente frente al instalador completo no se escribe
 * (el actualizador usará el instalador como siempre).
 */
const fs = require('fs');
const { createDelta } = require('../src/main/services/update/DeltaPatch');

const SEMVER = /^\d+\.\d+\.\d+$/;
const [oldDir, newDir, out, from, to, ...rest] = process.argv.slice(2);
if (!oldDir || !newDir || !out || !SEMVER.test(from || '') || !SEMVER.test(to || '')) {
  console.error('Uso: node scripts/make-delta.js <dir-anterior> <dir-nuevo> <salida.bin> <desde> <hasta> [--installer ruta] [--max-ratio 0.6]');
  process.exit(1);
}
const opt = (name) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : null;
};
const { buffer, stats } = createDelta(oldDir, newDir, { from, to });
console.log(`Delta ${from} → ${to}:`, JSON.stringify(stats));
const installer = opt('--installer');
const maxRatio = Number(opt('--max-ratio') || 0.6);
if (installer && buffer.length > fs.statSync(installer).size * maxRatio) {
  console.log('El parche no compensa frente al instalador completo; no se publica.');
  process.exit(0);
}
fs.writeFileSync(out, buffer);
console.log(`Escrito ${out} (${(buffer.length / 1024).toFixed(1)} KB)`);
