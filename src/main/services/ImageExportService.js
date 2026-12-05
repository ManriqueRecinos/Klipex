'use strict';

const path = require('path');

const PNG_PREFIX = 'data:image/png;base64,';

/** Portapapeles y guardado de imágenes. */
class ImageExportService {
  constructor({ clipboard, nativeImage, dialog, fsImpl = require('fs'), picturesDir, t = (k) => k }) {
    Object.assign(this, { clipboard, nativeImage, dialog, fs: fsImpl, picturesDir, t });
  }

  copyImage(dataUrl) {
    this.clipboard.writeImage(this.nativeImage.createFromDataURL(dataUrl));
  }

  copyText(text) {
    this.clipboard.writeText(String(text));
  }

  static defaultFileName(now = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `Klipex-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;
  }

  async savePng(dataUrl, parentWindow) {
    const dir = path.join(this.picturesDir, 'Klipex');
    await this.fs.promises.mkdir(dir, { recursive: true });
    const { canceled, filePath } = await this.dialog.showSaveDialog(parentWindow, {
      title: this.t('dialogs.save_capture'),
      defaultPath: path.join(dir, ImageExportService.defaultFileName()),
      filters: [{ name: this.t('dialogs.png_image'), extensions: ['png'] }]
    });
    if (canceled || !filePath) return { ok: false, canceled: true };
    // La ruta la eligió el usuario en el diálogo nativo; solo se fuerza la extensión.
    const target = path.extname(filePath).toLowerCase() === '.png' ? filePath : `${filePath}.png`;
    await this.fs.promises.writeFile(target, Buffer.from(dataUrl.slice(PNG_PREFIX.length), 'base64'));
    return { ok: true, filePath: target };
  }
}

module.exports = { ImageExportService };
