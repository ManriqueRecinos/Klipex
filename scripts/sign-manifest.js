#!/usr/bin/env node
'use strict';

/**
 * Crea y firma el manifiesto de actualización (latest.json, esquema 2).
 *
 *   UPDATE_SIGNING_KEY="<pem>" node scripts/sign-manifest.js <dir> <X.Y.Z> [--minimum X.Y.Z]
 *
 * Lee de <dir>: Klipex-Setup.exe, Klipex-Portable.exe y, si existen, delta-base.json
 * ({ from, fromSha256 }) con su parche Klipex-<from>-to-<X.Y.Z>.delta. Escribe
 * <dir>/latest.json y <dir>/latest.json.sig (Ed25519, base64) y borra delta-base.json.
 * La app (src-tauri/src/update.rs) verifica la firma con la clave pública embebida.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SEMVER = /^\d+\.\d+\.\d+$/;
const [dir, version, ...rest] = process.argv.slice(2);
const minIdx = rest.indexOf('--minimum');
const minimumVersion = minIdx >= 0 && SEMVER.test(rest[minIdx + 1] || '') ? rest[minIdx + 1] : null;

if (!dir || !SEMVER.test(version || '')) {
  console.error('Uso: node scripts/sign-manifest.js <dir> <X.Y.Z> [--minimum X.Y.Z]');
  process.exit(1);
}
const pem = process.env.UPDATE_SIGNING_KEY;
if (!pem) {
  console.error('Falta UPDATE_SIGNING_KEY.');
  process.exit(1);
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const fileRef = (name) => {
  const buf = fs.readFileSync(path.join(dir, name));
  return { name, size: buf.length, sha256: sha256(buf) };
};

const manifest = {
  schema: 2,
  version,
  minimumVersion,
  releaseDate: new Date().toISOString(),
  notesUrl: `https://github.com/ManriqueRecinos/Klipex/releases/tag/v${version}`,
  installer: fileRef('Klipex-Setup.exe'),
  portable: fileRef('Klipex-Portable.exe'),
  delta: null
};

const basePath = path.join(dir, 'delta-base.json');
if (fs.existsSync(basePath)) {
  const base = JSON.parse(fs.readFileSync(basePath, 'utf8'));
  const name = `Klipex-${base.from}-to-${version}.delta`;
  if (SEMVER.test(base.from) && /^[0-9a-f]{64}$/.test(base.fromSha256) && fs.existsSync(path.join(dir, name))) {
    manifest.delta = { from: base.from, fromSha256: base.fromSha256, ...fileRef(name) };
  } else {
    console.warn('delta-base.json no válido o falta el parche: se publica sin delta.');
  }
  fs.rmSync(basePath);
}

const bytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
const key = crypto.createPrivateKey(pem);
const signature = crypto.sign(null, bytes, key).toString('base64');
if (!crypto.verify(null, bytes, crypto.createPublicKey(key), Buffer.from(signature, 'base64'))) {
  console.error('Autoverificación de firma fallida.');
  process.exit(1);
}
fs.writeFileSync(path.join(dir, 'latest.json'), bytes);
fs.writeFileSync(path.join(dir, 'latest.json.sig'), `${signature}\n`);
console.log(JSON.stringify(manifest, null, 2));
