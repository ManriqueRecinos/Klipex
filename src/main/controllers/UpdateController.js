'use strict';

const { SEND, EVENTS } = require('../ipc/channels');
const { validators: v } = require('../ipc/validators');
const { windowOptions } = require('../views/windowOptions');

/** Ventana de actualización (vista update) conectada al UpdateService. */
class UpdateController {
  constructor({ windows, updates, settings, shell, app, onSettingsChanged }) {
    Object.assign(this, { windows, updates, settings, shell, app, onSettingsChanged });
    this.installing = false;
    updates.on('state', (state) => this.windows.send('update', EVENTS.UPDATE_STATE, state));
  }

  openWindow() {
    if (this.windows.focus('update')) return;
    const win = this.windows.open('update', { options: windowOptions.update() });
    win.setMenuBarVisibility(false);
    win.once('ready-to-show', () => !win.isDestroyed() && win.show());
    win.on('closed', () => {
      if (!this.installing) this.updates.cancel();
    });
  }

  async check({ manual }) {
    if (manual) this.openWindow();
    else if (!this.updates.shouldAutoCheck()) return;
    const found = await this.updates.check({ manual });
    if (found && !manual) this.openWindow();
  }

  async install() {
    const launched = await this.updates.install(this.settings.get().language);
    if (!launched) return;
    this.installing = true;
    // Pausa breve para mostrar "Instalando" y salir liberando los archivos.
    setTimeout(() => {
      this.app.quit();
      setTimeout(() => this.app.exit(0), 5000);
    }, 1200);
  }

  onAction(action) {
    switch (action) {
      case 'install':
      case 'retry':
        this.install();
        break;
      case 'recheck':
        this.updates.check({ manual: true });
        break;
      case 'cancel':
        this.updates.cancel();
        break;
      case 'skip':
        this.updates.skip();
        this.windows.close('update');
        break;
      case 'later':
      case 'close':
        if (!this.installing) this.windows.close('update');
        break;
      case 'github':
        this.shell.openExternal(this.updates.releasePage());
        break;
      default:
        break;
    }
  }

  register(router) {
    const fromUpdate = { from: ['update'] };
    router.on(SEND.UPDATE_READY, [], (event) => {
      event.sender.send(EVENTS.UPDATE_INIT, { current: this.app.getVersion(), lang: this.settings.get().language });
      event.sender.send(EVENTS.UPDATE_STATE, this.updates.state);
    }, fromUpdate);
    router.on(SEND.UPDATE_ACTION, [v.updateAction], (_e, action) => this.onAction(action), fromUpdate);
    router.on(SEND.CHECK_UPDATES, [], () => this.check({ manual: true }));
  }
}

module.exports = { UpdateController };
