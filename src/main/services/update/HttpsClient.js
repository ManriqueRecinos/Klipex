'use strict';

const https = require('https');
const fs = require('fs');
const crypto = require('crypto');

const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 5;

/** Cliente HTTPS mínimo con política de URLs, límites de tamaño, progreso y cancelación. */
class HttpsClient {
  constructor({ policy, userAgent, httpsImpl = https, fsImpl = fs }) {
    Object.assign(this, { policy, userAgent, https: httpsImpl, fs: fsImpl });
  }

  request(rawUrl, { accept = 'application/octet-stream', signal = null, timeout = 30000 } = {}, depth = 0) {
    return new Promise((resolve, reject) => {
      let url;
      try {
        url = this.policy.check(rawUrl, { redirect: depth > 0 });
      } catch (err) {
        reject(err);
        return;
      }
      const options = { headers: { 'User-Agent': this.userAgent, Accept: accept }, timeout };
      if (signal) options.signal = signal;
      const req = this.https.get(url, options, (res) => {
        if (REDIRECT_CODES.has(res.statusCode) && res.headers.location) {
          res.resume();
          if (depth >= MAX_REDIRECTS) {
            reject(new Error('Demasiadas redirecciones HTTP.'));
            return;
          }
          const next = new URL(res.headers.location, url).toString();
          resolve(this.request(next, { accept, signal, timeout }, depth + 1));
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`Respuesta HTTP ${res.statusCode}.`));
          return;
        }
        resolve({ res, req });
      });
      req.on('timeout', () => req.destroy(new Error('Tiempo de espera agotado.')));
      req.on('error', reject);
    });
  }

  async getBuffer(rawUrl, { maxBytes, accept } = {}) {
    const { res, req } = await this.request(rawUrl, { accept, timeout: 15000 });
    return new Promise((resolve, reject) => {
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total > maxBytes) {
          req.destroy(new Error('La respuesta excede el tamaño permitido.'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('error', reject);
      req.on('error', reject);
      res.on('end', () => resolve(Buffer.concat(chunks)));
    });
  }

  /**
   * Descarga a `destPath` (creación exclusiva, sin seguir symlinks) calculando
   * SHA-256 en streaming. Aborta si se supera `expectedSize`.
   */
  async download(rawUrl, destPath, { expectedSize, onProgress = null, signal = null }) {
    const { res, req } = await this.request(rawUrl, { signal, timeout: 60000 });
    return new Promise((resolve, reject) => {
      const out = this.fs.createWriteStream(destPath, { flags: 'wx', mode: 0o600 });
      const hash = crypto.createHash('sha256');
      let received = 0;
      let lastEmit = 0;
      let failed = false;
      const fail = (err) => {
        if (failed) return;
        failed = true;
        req.destroy();
        out.destroy();
        out.once('close', () => this.fs.unlink(destPath, () => reject(err)));
      };
      res.on('data', (chunk) => {
        received += chunk.length;
        if (received > expectedSize) {
          fail(new Error('El instalador es más grande que lo declarado en el manifiesto firmado.'));
          return;
        }
        hash.update(chunk);
        const now = Date.now();
        if (onProgress && now - lastEmit > 100) {
          lastEmit = now;
          onProgress(received, expectedSize);
        }
      });
      res.on('error', fail);
      req.on('error', fail);
      out.on('error', fail);
      out.on('finish', () => {
        if (failed) return;
        if (onProgress) onProgress(received, expectedSize);
        resolve({ sha256: hash.digest('hex'), size: received });
      });
      res.pipe(out);
    });
  }
}

/** SHA-256 de un archivo en disco (re-verificación justo antes de ejecutar). */
function sha256File(filePath, fsImpl = fs) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fsImpl.createReadStream(filePath)
      .on('data', (c) => hash.update(c))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

module.exports = { HttpsClient, sha256File };
