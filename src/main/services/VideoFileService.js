'use strict';

const path = require('path');
const crypto = require('crypto');
const { resolveInside } = require('../config/paths');

const VIDEO_ID_RE = /^klipex-[A-Za-z0-9-]{1,80}\.webm$/;
const EXTENSIONS = Object.freeze(['webm', 'mp4']);

/**
 * Grabaciones temporales en userData/video-cache. Los renderers solo conocen un
 * id opaco; nunca una ruta. Así ningún IPC puede copiar o borrar archivos fuera
 * de la caché (antes video:save-final / video:discard aceptaban cualquier ruta).
 */
class VideoFileService {
  constructor({ cacheDir, videosDir, dialog, shell, fsImpl = require('fs') }) {
    Object.assign(this, { cacheDir, videosDir, dialog, shell, fs: fsImpl });
  }

  static isValidId(id) {
    return typeof id === 'string' && VIDEO_ID_RE.test(id);
  }

  static safeExtension(ext) {
    return EXTENSIONS.includes(ext) ? ext : 'webm';
  }

  resolve(id) {
    if (!VideoFileService.isValidId(id)) throw new Error('Id de video inválido.');
    return resolveInside(this.cacheDir, id);
  }

  async store(buffer) {
    await this.fs.promises.mkdir(this.cacheDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const id = `klipex-${stamp}-${crypto.randomBytes(3).toString('hex')}.webm`;
    await this.fs.promises.writeFile(this.resolve(id), Buffer.from(buffer), { flag: 'wx' });
    return id;
  }

  async askTarget(baseName, ext, parentWindow) {
    await this.fs.promises.mkdir(this.videosDir, { recursive: true });
    const { canceled, filePath } = await this.dialog.showSaveDialog(parentWindow, {
      defaultPath: path.join(this.videosDir, `${baseName}.${ext}`),
      filters: [{ name: `Video ${ext.toUpperCase()}`, extensions: [ext] }]
    });
    return canceled || !filePath ? null : filePath;
  }

  /** Guarda una grabación de la caché donde el usuario elija y la elimina de la caché. */
  async saveAs(id, ext, parentWindow) {
    const source = this.resolve(id);
    const safeExt = VideoFileService.safeExtension(ext);
    const target = await this.askTarget(path.basename(id, '.webm'), safeExt, parentWindow);
    if (!target) return { ok: false, canceled: true };
    await this.fs.promises.copyFile(source, target);
    await this.fs.promises.unlink(source).catch(() => {});
    this.shell.showItemInFolder(target);
    return { ok: true, filePath: target };
  }

  /** Exporta un video generado en el editor directamente a la ruta elegida. */
  async exportBuffer(buffer, ext, parentWindow) {
    const safeExt = VideoFileService.safeExtension(ext);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const target = await this.askTarget(`klipex-edit-${stamp}`, safeExt, parentWindow);
    if (!target) return { ok: false, canceled: true };
    await this.fs.promises.writeFile(target, Buffer.from(buffer));
    this.shell.showItemInFolder(target);
    return { ok: true, filePath: target };
  }

  async discard(id) {
    await this.fs.promises.unlink(this.resolve(id)).catch(() => {});
    return true;
  }
}

module.exports = { VideoFileService, VIDEO_ID_RE };
