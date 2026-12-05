'use strict';

const { SEND } = require('../ipc/channels');
const { windowOptions } = require('../views/windowOptions');

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/** Barra flotante: mostrar/ocultar y ocultarla mientras se captura la pantalla. */
class ToolbarController {
  constructor({ windows, screen, settings, platform = process.platform }) {
    Object.assign(this, { windows, screen, settings, platform });
  }

  create({ show = true } = {}) {
    if (this.windows.isOpen('toolbar')) {
      if (show) this.windows.focus('toolbar');
      return Promise.resolve();
    }
    const win = this.windows.open('toolbar', { options: windowOptions.toolbar(this.screen.getPrimaryDisplay().workArea) });
    if (this.platform === 'darwin') {
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      win.setAlwaysOnTop(true, 'floating');
    }
    return new Promise((resolve) => {
      win.webContents.once('did-finish-load', () => {
        if (show && !win.isDestroyed()) win.show();
        resolve();
      });
    });
  }

  show() {
    if (!this.windows.focus('toolbar')) this.create({ show: true });
  }

  toggle() {
    const win = this.windows.get('toolbar');
    if (win && win.isVisible()) win.hide();
    else this.show();
  }

  hide() {
    const win = this.windows.get('toolbar');
    if (win) win.hide();
  }

  /** Ejecuta `task` con la barra oculta (si el ajuste lo pide) y la restaura después. */
  async whileHidden(task, settleMs = 60) {
    const win = this.windows.get('toolbar');
    const hide = Boolean(win && win.isVisible() && this.settings.get().captureOptions.hideToolbarOnCapture);
    if (hide) {
      win.hide();
      await delay(settleMs);
    }
    try {
      return await task();
    } finally {
      const again = this.windows.get('toolbar');
      if (hide && again) again.showInactive();
    }
  }

  register(router, { quit }) {
    router.on(SEND.MINIMIZE_TOOLBAR, [], () => this.hide());
    router.on(SEND.QUIT_APP, [], () => quit());
  }
}

module.exports = { ToolbarController };
