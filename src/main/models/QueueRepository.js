'use strict';

const fs = require('fs');
const { resolveInside } = require('../config/paths');
const { CaptureQueue } = require('./CaptureQueue');

const IMAGE_PREFIX_RE = /^data:image\/(png|jpeg);base64,/;

/**
 * Persistencia de la cola en userData/queue-cache (queue.json + <id>.png).
 * Toda ruta se construye con resolveInside a partir de ids validados.
 */
class QueueRepository {
  constructor({ dir, fsImpl = fs }) {
    this.dir = dir;
    this.fs = fsImpl;
    this.indexFile = resolveInside(dir, 'queue.json');
  }

  fileFor(id) {
    if (!CaptureQueue.isValidId(id)) throw new Error('Id de cola inválido.');
    return resolveInside(this.dir, `${id}.png`);
  }

  load() {
    try {
      const raw = JSON.parse(this.fs.readFileSync(this.indexFile, 'utf8'));
      if (!Array.isArray(raw)) return [];
      return raw
        .map((entry) => {
          try {
            const file = this.fileFor(entry && entry.id);
            const b64 = this.fs.readFileSync(file).toString('base64');
            return {
              id: entry.id,
              createdAt: Number(entry.createdAt) || Date.now(),
              dataUrl: `data:image/png;base64,${b64}`
            };
          } catch (_err) {
            return null;
          }
        })
        .filter(Boolean);
    } catch (_err) {
      return [];
    }
  }

  async save(items) {
    await this.fs.promises.mkdir(this.dir, { recursive: true });
    const keep = new Set();
    const index = [];
    for (const item of items) {
      const file = this.fileFor(item.id);
      keep.add(`${item.id}.png`);
      if (!this.fs.existsSync(file) && typeof item.dataUrl === 'string' && IMAGE_PREFIX_RE.test(item.dataUrl)) {
        await this.fs.promises.writeFile(file, Buffer.from(item.dataUrl.replace(IMAGE_PREFIX_RE, ''), 'base64'));
      }
      index.push({ id: item.id, fileName: `${item.id}.png`, createdAt: item.createdAt });
    }
    await this.fs.promises.writeFile(this.indexFile, JSON.stringify(index, null, 2), 'utf8');
    // Borrar imágenes huérfanas de elementos eliminados.
    for (const name of await this.fs.promises.readdir(this.dir)) {
      if (name.endsWith('.png') && !keep.has(name)) {
        await this.fs.promises.unlink(resolveInside(this.dir, name)).catch(() => {});
      }
    }
  }
}

module.exports = { QueueRepository };
