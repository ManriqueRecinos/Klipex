#!/usr/bin/env node
'use strict';

/**
 * Genera el par de claves Ed25519 del actualizador.
 *
 *   node scripts/update-keys.js <ruta-privada-fuera-del-repo>
 *
 * - La clave PRIVADA se escribe en la ruta indicada (nunca dentro del repo) y
 *   debe guardarse como secreto UPDATE_SIGNING_KEY en GitHub Actions.
 * - La clave PÚBLICA se escribe en PUBLIC_KEY_PEM de src-tauri/src/update.rs.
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
const out = path.join(root, 'src-tauri', 'src', 'update.rs');
const rust = fs.readFileSync(out, 'utf8');
const line = /^const PUBLIC_KEY_PEM: &str = ".*";$/m;
if (!line.test(rust)) {
  console.error('No se encontró PUBLIC_KEY_PEM en update.rs.');
  process.exit(1);
}
fs.writeFileSync(out, rust.replace(line, () => `const PUBLIC_KEY_PEM: &str = ${JSON.stringify(pem + '\n')};`));
console.log(`Clave privada: ${privatePath}`);
console.log(`Clave pública escrita en ${path.relative(root, out)}`);
