'use strict';

const crypto = require('crypto');
const { parseSemver } = require('./semver');

const SHA256_RE = /^[a-f0-9]{64}$/;
const SIG_RE = /^[A-Za-z0-9+/]{86}==$/; // Ed25519: 64 bytes en base64

/**
 * Verifica el manifiesto latest.json firmado con Ed25519 y valida su esquema.
 * Sin clave pública configurada falla cerrado (nunca se actualiza sin firma).
 */
class ManifestVerifier {
  constructor({ publicKeyPem, installerName }) {
    this.installerName = installerName;
    this.publicKey = null;
    if (publicKeyPem) {
      const key = crypto.createPublicKey(publicKeyPem);
      if (key.asymmetricKeyType !== 'ed25519') throw new Error('La clave pública de actualización debe ser Ed25519.');
      this.publicKey = key;
    }
  }

  isConfigured() {
    return this.publicKey !== null;
  }

  verify(manifestBytes, signatureText) {
    if (!this.publicKey) throw new Error('Esta compilación no tiene clave pública de actualización: actualización automática deshabilitada.');
    const sig = String(signatureText || '').trim();
    if (!SIG_RE.test(sig)) throw new Error('Firma del manifiesto con formato inválido.');
    const ok = crypto.verify(null, Buffer.from(manifestBytes), this.publicKey, Buffer.from(sig, 'base64'));
    if (!ok) throw new Error('La firma del manifiesto de actualización NO es válida.');
    return this.validate(JSON.parse(Buffer.from(manifestBytes).toString('utf8')));
  }

  validate(m) {
    const fail = (msg) => {
      throw new Error(`Manifiesto inválido: ${msg}`);
    };
    if (!m || typeof m !== 'object') fail('no es un objeto');
    if (m.schema !== 1) fail('esquema no soportado');
    if (!parseSemver(m.version) || String(m.version).startsWith('v')) fail('versión');
    if (m.minimumVersion !== null && m.minimumVersion !== undefined && !parseSemver(m.minimumVersion)) fail('versión mínima');
    const inst = m.installer;
    if (!inst || inst.name !== this.installerName) fail('instalador');
    if (!Number.isSafeInteger(inst.size) || inst.size <= 0) fail('tamaño');
    if (!SHA256_RE.test(String(inst.sha256 || ''))) fail('sha256');
    let delta = null;
    if (m.delta !== undefined && m.delta !== null) {
      const d = m.delta;
      if (!d || typeof d !== 'object' || !parseSemver(d.from) || d.name !== 'Klipex-Delta.bin') fail('delta');
      if (!Number.isSafeInteger(d.size) || d.size <= 0 || !SHA256_RE.test(String(d.sha256 || ''))) fail('delta');
      delta = { from: d.from, name: d.name, size: d.size, sha256: d.sha256 };
    }
    return {
      delta,
      version: m.version,
      minimumVersion: m.minimumVersion || null,
      releaseDate: typeof m.releaseDate === 'string' ? m.releaseDate : null,
      authenticode: m.signed === true,
      installer: { name: inst.name, size: inst.size, sha256: inst.sha256 }
    };
  }
}

module.exports = { ManifestVerifier };
