'use strict';

const { SEND, EVENTS } = require('../ipc/channels');
const { validators: v } = require('../ipc/validators');
const { windowOptions } = require('../views/windowOptions');

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/** Capturas de imagen: recorte (Alt+S), pantalla completa y selector de monitores. */
class CaptureController {
  constructor({ windows, capture, toolbar, editor, platform = process.platform }) {
    Object.assign(this, { windows, capture, toolbar, editor, platform });
    this.pickerPurpose = 'capture';
    this.onPickVideoSource = null;
    this.cropReveal = null;
  }

  async captureRegion() {
    if (!(await this.capture.ensurePermission())) return;
    try {
      const display = this.capture.displayUnderCursor();
      const dataUrl = await this.toolbar.whileHidden(() => this.capture.captureDisplay(display));
      if (!dataUrl) return;
      this.openCrop(display, dataUrl);
    } catch (err) {
      console.error('[capture] Recorte fallido:', err);
    }
  }

  openCrop(display, dataUrl) {
    const win = this.windows.open('crop', { options: windowOptions.crop(display.bounds) });
    if (this.platform === 'darwin') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setBounds(display.bounds);

    let shown = false;
    let fallback = null;
    const reveal = () => {
      if (shown || win.isDestroyed()) return;
      shown = true;
      clearTimeout(fallback);
      win.show();
      win.focus();
    };
    this.cropReveal = { win, reveal };

    // Salida de emergencia si la vista no responde (Shift+Esc o Alt+F4; Esc antes de mostrarse).
    win.webContents.on('before-input-event', (_e, input) => {
      if (input.type !== 'keyDown') return;
      const emergency = (input.key === 'Escape' && (!shown || input.shift)) || (input.key === 'F4' && input.alt);
      if (emergency && !win.isDestroyed()) win.close();
    });
    win.webContents.once('did-finish-load', () => {
      if (win.isDestroyed()) return;
      win.webContents.send(EVENTS.CROP_INIT, dataUrl);
      fallback = setTimeout(reveal, 350);
    });
    win.on('closed', () => {
      clearTimeout(fallback);
      if (this.cropReveal && this.cropReveal.win === win) this.cropReveal = null;
    });
  }

  async captureFullScreen() {
    if (!(await this.capture.ensurePermission())) return;
    try {
      if (this.capture.displayCount() <= 1) {
        const dataUrl = await this.toolbar.whileHidden(() => this.capture.captureDisplay());
        if (dataUrl) this.editor.open(dataUrl);
        return;
      }
      const screens = await this.toolbar.whileHidden(() => this.capture.listScreens(), 150);
      this.openPicker(screens, 'capture');
    } catch (err) {
      console.error('[capture] Pantalla completa fallida:', err);
    }
  }

  /** Selector de monitor; `purpose` = 'capture' | 'video'. */
  openPicker(screens, purpose) {
    this.pickerPurpose = purpose;
    const win = this.windows.open('picker', { options: windowOptions.picker() });
    win.setMenuBarVisibility(false);
    win.webContents.once('did-finish-load', () => {
      if (!win.isDestroyed()) win.webContents.send(EVENTS.PICKER_INIT, screens);
    });
  }

  async captureSource(sourceId) {
    try {
      const display = this.capture.screen.getPrimaryDisplay();
      const dataUrl = await this.toolbar.whileHidden(() => this.capture.captureDisplay(display, sourceId));
      if (dataUrl) this.editor.open(dataUrl);
    } catch (err) {
      console.error('[capture] Captura del monitor elegido fallida:', err);
    }
  }

  register(router) {
    router.on(SEND.TRIGGER_CAPTURE, [], () => this.captureRegion());
    router.on(SEND.TRIGGER_FULLSCREEN, [], () => this.captureFullScreen());
    router.on(SEND.CROP_READY, [], () => this.cropReveal && this.cropReveal.reveal(), { from: ['crop'] });
    router.on(SEND.CROP_CANCEL, [], () => this.windows.close('crop'), { from: ['crop'] });
    router.on(SEND.CROP_COMPLETE, [v.pngDataUrl], (_e, dataUrl) => {
      this.windows.close('crop');
      this.editor.open(dataUrl);
    }, { from: ['crop'] });
    router.on(SEND.PICKER_CANCEL, [], () => this.windows.close('picker'), { from: ['picker'] });
    router.on(SEND.PICKER_SELECT, [v.sourceId], async (_e, sourceId) => {
      const win = this.windows.get('picker');
      if (win) {
        win.hide();
        win.close();
        await delay(220);
      }
      if (this.pickerPurpose === 'video' && this.onPickVideoSource) {
        this.pickerPurpose = 'capture';
        await this.onPickVideoSource(sourceId);
        return;
      }
      await this.captureSource(sourceId);
    }, { from: ['picker'] });
  }
}

module.exports = { CaptureController };
