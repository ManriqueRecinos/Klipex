#!/usr/bin/env node
'use strict';

/**
 * Genera el par de claves Ed25519 del actualizador.
 *
 *   node scripts/update-keys.js <ruta-privada-fuera-del-repo>
 *
 * - La clave PRIVADA se escribe en la ruta indicada (nunca dentro del repo) y
 *   debe guardarse como secreto UPDATE_SIGNING_KEY en GitHub Actions.
 * - La clave PÚBLICA se escribe en src/main/services/update/publicKey.js.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const target = process.argv[2];
if (!target) {
  console.error('Uso: node scripts/update-keys.js <ruta-de-la-clave-privada.pem>');
  process.exit(1);
}
const privatePath = path.resolve(target);
const rel = path.relative(root, privatePath);
if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) {
  console.error('La clave privada NO puede guardarse dentro del repositorio.');
  process.exit(1);
}
if (fs.existsSync(privatePath)) {
  console.error(`Ya existe ${privatePath}; no se sobrescribe.`);
  process.exit(1);
}

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
fs.mkdirSync(path.dirname(privatePath), { recursive: true });
fs.writeFileSync(privatePath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });

const pem = publicKey.export({ type: 'spki', format: 'pem' }).trim();
const out = path.join(root, 'src', 'main', 'services', 'update', 'publicKey.js');
fs.writeFileSync(
  out,
  `'use strict';\n\n// Clave pública Ed25519 que verifica latest.json (generada con scripts/update-keys.js).\n// La clave privada vive solo en el secreto UPDATE_SIGNING_KEY de GitHub Actions.\nmodule.exports = ${JSON.stringify(pem + '\n')};\n`
);
console.log(`Clave privada: ${privatePath}`);
console.log(`Clave pública escrita en ${path.relative(root, out)}`);
