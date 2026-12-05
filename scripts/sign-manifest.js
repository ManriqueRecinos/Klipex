#!/usr/bin/env node
'use strict';

/**
 * Crea y firma latest.json para el instalador de Windows.
 *
 *   UPDATE_SIGNING_KEY="<pem>" node scripts/sign-manifest.js <dir> <version> [--authenticode] [--minimum X.Y.Z] [--delta-from X.Y.Z]
 *
 * Escribe <dir>/latest.json y <dir>/latest.json.sig (Ed25519, base64).
 * Con --tauri firma en su lugar latest-tauri.json para Klipex-Tauri-Setup.exe (versión Tauri).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SEMVER = /^\d+\.\d+\.\d+$/;
const [dir, version, ...rest] = process.argv.slice(2);
const authenticode = rest.includes('--authenticode');
const minIdx = rest.indexOf('--minimum');
const deltaIdx = rest.indexOf('--delta-from');
const deltaFrom = deltaIdx >= 0 && SEMVER.test(rest[deltaIdx + 1] || '') ? rest[deltaIdx + 1] : null;
const minimumVersion = minIdx >= 0 && SEMVER.test(rest[minIdx + 1] || '') ? rest[minIdx + 1] : null;

if (!dir || !SEMVER.test(version || '')) {
  console.error('Uso: node scripts/sign-manifest.js <dir> <X.Y.Z> [--authenticode] [--minimum X.Y.Z] [--delta-from X.Y.Z]');
  process.exit(1);
}
const pem = process.env.UPDATE_SIGNING_KEY;
if (!pem) {
  console.error('Falta UPDATE_SIGNING_KEY.');
  process.exit(1);
}

const tauri = rest.includes('--tauri');
const installerName = tauri ? 'Klipex-Tauri-Setup.exe' : 'Klipex-Setup.exe';
const manifestName = tauri ? 'latest-tauri.json' : 'latest.json';
const installer = fs.readFileSync(path.join(dir, installerName));
const manifest = {
  schema: 1,
  version,
  minimumVersion,
  releaseDate: new Date().toISOString(),
  notesUrl: `https://github.com/ManriqueRecinos/Klipex/releases/tag/v${version}`,
  signed: authenticode,
  installer: {
    name: installerName,
    size: installer.length,
    sha256: crypto.createHash('sha256').update(installer).digest('hex')
  }
};
const deltaPath = path.join(dir, 'Klipex-Delta.bin');
if (!tauri && deltaFrom && fs.existsSync(deltaPath)) {
  const delta = fs.readFileSync(deltaPath);
  manifest.delta = { from: deltaFrom, name: 'Klipex-Delta.bin', size: delta.length, sha256: crypto.createHash('sha256').update(delta).digest('hex') };
}
const bytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
const key = crypto.createPrivateKey(pem);
const signature = crypto.sign(null, bytes, key).toString('base64');
if (!crypto.verify(null, bytes, crypto.createPublicKey(key), Buffer.from(signature, 'base64'))) {
  console.error('Autoverificación de firma fallida.');
  process.exit(1);
}
fs.writeFileSync(path.join(dir, manifestName), bytes);
fs.writeFileSync(path.join(dir, `${manifestName}.sig`), `${signature}\n`);
console.log(JSON.stringify(manifest, null, 2));
