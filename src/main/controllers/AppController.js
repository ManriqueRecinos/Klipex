'use strict';

const { windowOptions } = require('../views/windowOptions');
const Shortcuts = require('../../renderer/shared/shortcuts');

const SPLASH_MIN_DURATION_MS = 1400;
const AUTO_UPDATE_DELAY_MS = 10000;

/** Ciclo de vida: arranque con splash, bandeja, segunda instancia y salida. */
class AppController {
  constructor({ app, windows, toolbar, tray, settings, updateController, actions, t, platform = process.platform }) {
    Object.assign(this, { app, windows, toolbar, tray, settings, updateController, actions, t, platform });
    // Idioma o atajos nuevos → menú de la bandeja actualizado.
    settings.on('change', () => this.refreshTray());
  }

  trayModel() {
    const available = this.platform === 'win32' || this.platform === 'darwin';
    const packaged = this.app.isPackaged;
    const s = this.settings.get();
    const fmt = (accel) => Shortcuts.format(accel, this.platform);
    return {
      shortcuts: { region: fmt(s.captureShortcut), fullScreen: fmt(s.fullScreenShortcut), videoScreen: fmt(s.videoScreenShortcut), videoRegion: fmt(s.videoRegionShortcut) },
      autoCheckUpdates: s.autoCheckUpdates,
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
      },
      setOpenAtLogin: (checked) => {
        this.app.setLoginItemSettings({ openAtLogin: checked, args: ['--hidden'] });
        this.refreshTray();
      }
    }, this.t);
    this.tray.setTooltip(this.t('tray.tooltip', this.trayModel().shortcuts));
  }

  onSecondInstance() {
    if (this.windows.focus('splash')) return;
    this.toolbar.show();
  }

  async start({ hidden }) {
    this.tray.create({ tooltip: 'Klipex', onClick: () => this.toolbar.toggle() });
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
