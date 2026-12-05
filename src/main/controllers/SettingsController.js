'use strict';

const { SEND, INVOKE, EVENTS } = require('../ipc/channels');
const { validators: v } = require('../ipc/validators');
const { toPublicSettings, RENDERER_EDITABLE_KEYS } = require('../models/settingsSchema');
const { windowOptions } = require('../views/windowOptions');

/** Ajustes: lectura/escritura desde la vista, ventana de ajustes y atajos globales. */
class SettingsController {
  constructor({ windows, settings, shortcuts, actions }) {
    Object.assign(this, { windows, settings, shortcuts, actions });
    settings.on('change', (s) => windows.broadcast(EVENTS.SETTINGS_UPDATED, toPublicSettings(s)));
  }

  /** Registra los atajos globales según los ajustes. Devuelve los que fallaron. */
  applyShortcuts() {
    const s = this.settings.get();
    return this.shortcuts.setPermanent([
      [s.fullScreenShortcut, this.actions.captureFullScreen],
      [s.captureShortcut, this.actions.captureRegion],
      [s.videoScreenShortcut, () => this.actions.startVideo('screen')],
      [s.videoRegionShortcut, () => this.actions.startVideo('region')]
    ]);
  }

  openWindow(tab = 'general', single = false) {
    const query = { tab: tab || 'general', single: single ? '1' : '0' };
    const existing = this.windows.get('settings');
    if (existing) {
      this.windows.load(existing, 'settings', query);
      this.windows.focus('settings');
      return;
    }
    const win = this.windows.open('settings', { query, options: windowOptions.settings() });
    win.setMenuBarVisibility(false);
    win.on('closed', () => {
      this.shortcuts.resume();
      this.applyShortcuts();
    });
  }

  update(partial) {
    const previous = this.settings.get();
    const allowed = {};
    for (const key of RENDERER_EDITABLE_KEYS) if (key in partial) allowed[key] = partial[key];
    const next = this.settings.update(allowed);
    const failed = this.shortcuts.paused ? [] : this.applyShortcuts();
    if (failed.length) {
      this.settings.update(previous);
      this.applyShortcuts();
      return { ok: false, error: `No se pudo registrar el atajo: ${failed.join(', ')}` };
    }
    return { ok: true, settings: toPublicSettings(next) };
  }

  register(router) {
    router.handle(INVOKE.SETTINGS_GET, [], () => toPublicSettings(this.settings.get()), { rejected: {} });
    router.handle(INVOKE.SETTINGS_UPDATE, [v.plainObject], (_e, partial) => this.update(partial), { from: ['settings'] });
    router.on(SEND.SETTINGS_OPEN, [v.settingsTab, v.optionalBoolean], (_e, tab, single) => this.openWindow(tab, single));
    router.on(SEND.SETTINGS_PAUSE_SHORTCUTS, [v.boolean], (_e, paused) => {
      if (paused) this.shortcuts.pause();
      else {
        this.shortcuts.resume();
        this.applyShortcuts();
      }
    }, { from: ['settings'] });
  }
}

module.exports = { SettingsController };
