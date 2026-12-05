'use strict';

const fs = require('fs');

/** Icono y menú de la bandeja del sistema. Las acciones llegan inyectadas. */
class TrayView {
  constructor({ Tray, Menu, nativeImage, iconPath, platform = process.platform }) {
    Object.assign(this, { Tray, Menu, nativeImage, iconPath, platform });
    this.tray = null;
  }

  buildIcon() {
    const { nativeImage } = this;
    if (this.platform === 'darwin') {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="none" stroke="#000000" stroke-width="1.8"/><circle cx="8" cy="8" r="2.8" fill="#000000"/></svg>';
      const icon = nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
      icon.setTemplateImage(true);
      return icon;
    }
    if (fs.existsSync(this.iconPath)) {
      const logo = nativeImage.createFromPath(this.iconPath);
      if (!logo.isEmpty()) {
        // logo.png tiene ~22% de margen transparente: se recorta al contenido.
        const { width: w, height: h } = logo.getSize();
        const inset = Math.round(w * 0.215);
        const cropped = logo.crop({ x: inset, y: inset, width: w - inset * 2, height: h - inset * 2 });
        const icon = nativeImage.createEmpty();
        [[1, 16], [1.25, 20], [1.5, 24], [2, 32]].forEach(([scaleFactor, size]) => {
          icon.addRepresentation({ scaleFactor, buffer: cropped.resize({ width: size, height: size, quality: 'best' }).toPNG() });
        });
        return icon;
      }
    }
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="#3499cb"/><circle cx="8" cy="8" r="3" fill="#ffffff"/></svg>';
    return nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
  }

  create({ onClick, tooltip }) {
    this.tray = new this.Tray(this.buildIcon());
    this.tray.setToolTip(tooltip);
    this.tray.on('click', onClick);
  }

  /** `model`: { autoCheckUpdates, login: { available, packaged, checked } } y acciones. */
  render(model, actions) {
    if (!this.tray) return;
    const template = [
      { label: 'Mostrar barra flotante', click: actions.showToolbar },
      { label: 'Capturar recorte (Alt+S)', click: actions.captureRegion },
      { label: 'Capturar pantalla (Ctrl+Shift+S)', click: actions.captureFullScreen },
      { label: 'Ver imágenes en cola', click: actions.openQueue },
      { label: 'Configuraciones', click: actions.openSettings },
      { type: 'separator' },
      { label: 'Buscar actualizaciones...', click: actions.checkUpdates },
      {
        label: 'Buscar actualizaciones al iniciar',
        type: 'checkbox',
        checked: model.autoCheckUpdates,
        click: (item) => actions.setAutoCheckUpdates(item.checked)
      }
    ];
    if (model.login.available) {
      template.push(
        { type: 'separator' },
        {
          label: model.login.packaged ? 'Iniciar con el sistema' : 'Iniciar con el sistema (solo versión instalada)',
          type: 'checkbox',
          checked: model.login.checked,
          enabled: model.login.packaged,
          click: (item) => actions.setOpenAtLogin(item.checked)
        }
      );
    }
    template.push({ type: 'separator' }, { label: 'Salir', click: actions.quit });
    this.tray.setContextMenu(this.Menu.buildFromTemplate(template));
  }

  destroy() {
    if (this.tray) this.tray.destroy();
    this.tray = null;
  }
}

module.exports = { TrayView };
