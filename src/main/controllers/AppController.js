'use strict';

const { windowOptions } = require('../views/windowOptions');

const SPLASH_MIN_DURATION_MS = 1400;
const AUTO_UPDATE_DELAY_MS = 10000;

/** Ciclo de vida: arranque con splash, bandeja, segunda instancia y salida. */
class AppController {
  constructor({ app, windows, toolbar, tray, settings, updateController, actions, platform = process.platform }) {
    Object.assign(this, { app, windows, toolbar, tray, settings, updateController, actions, platform });
  }

  trayModel() {
    const available = this.platform === 'win32' || this.platform === 'darwin';
    const packaged = this.app.isPackaged;
    return {
      autoCheckUpdates: this.settings.get().autoCheckUpdates,
      login: {
        available,
        packaged,
        checked: available && packaged ? Boolean(this.app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin) : false
      }
    };
  }

  refreshTray() {
    this.tray.render(this.trayModel(), {
      ...this.actions,
      setAutoCheckUpdates: (checked) => {
        this.settings.update({ autoCheckUpdates: checked });
        this.refreshTray();
      },
      setOpenAtLogin: (checked) => {
        this.app.setLoginItemSettings({ openAtLogin: checked, args: ['--hidden'] });
        this.refreshTray();
      }
    });
  }

  onSecondInstance() {
    if (this.windows.focus('splash')) return;
    this.toolbar.show();
  }

  async start({ hidden }) {
    this.tray.create({
      tooltip: this.platform === 'darwin' ? 'Klipex (⌥S / ⌘⇧S)' : 'Klipex (Alt+S / Ctrl+Shift+S)',
      onClick: () => this.toolbar.toggle()
    });
    this.refreshTray();

    if (hidden) {
      await this.toolbar.create({ show: false });
    } else {
      this.windows.open('splash', { options: windowOptions.splash() });
      await Promise.all([
        this.toolbar.create({ show: false }),
        new Promise((r) => setTimeout(r, SPLASH_MIN_DURATION_MS))
      ]);
      this.windows.close('splash');
      this.toolbar.show();
    }

    setTimeout(() => this.updateController.check({ manual: false }), AUTO_UPDATE_DELAY_MS);
    this.app.on('activate', () => this.toolbar.show());
  }
}

module.exports = { AppController };
