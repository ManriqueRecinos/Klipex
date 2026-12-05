'use strict';

const { SEND, INVOKE, EVENTS } = require('../ipc/channels');
const { validators: v } = require('../ipc/validators');
const { toPublicSettings, RENDERER_EDITABLE_KEYS, sanitizeSettings } = require('../models/settingsSchema');
const Shortcuts = require('../../renderer/shared/shortcuts');
const { DEFAULT_SETTINGS } = require('../config/constants');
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

  /** Valida atajos (tipo, reservados y conflictos). Devuelve { field, errorKey } o null. */
  static checkShortcuts(next) {
    for (const field of Shortcuts.GLOBAL_FIELDS) {
      const errorKey = Shortcuts.validate(next[field], 'global');
      if (errorKey) return { field, errorKey };
    }
    const queueError = Shortcuts.validate(next.queueShortcut, 'queue');
    if (queueError) return { field: 'queueShortcut', errorKey: queueError };
    for (const [id, accel] of Object.entries(next.toolShortcuts)) {
      const errorKey = Shortcuts.validate(accel, 'tool');
      if (errorKey) return { field: `tool:${id}`, errorKey };
    }
    const globals = Object.fromEntries(Shortcuts.GLOBAL_FIELDS.map((f) => [f, next[f]]));
    const tools = Object.fromEntries(Object.entries(next.toolShortcuts).map(([id, a]) => [`tool:${id}`, a]));
    const conflict = Object.keys(Shortcuts.findConflicts(globals))[0] || Object.keys(Shortcuts.findConflicts(tools))[0];
    return conflict ? { field: conflict, errorKey: 'shortcuts.error_conflict' } : null;
  }

  update(partial) {
    const previous = this.settings.get();
    const allowed = {};
    for (const key of RENDERER_EDITABLE_KEYS) if (key in partial) allowed[key] = partial[key];
    const candidate = sanitizeSettings({ ...previous, ...allowed }, previous);
    const invalid = SettingsController.checkShortcuts(candidate);
    if (invalid) return { ok: false, ...invalid };
    const next = this.settings.update(allowed);
    const failed = (this.shortcuts.paused ? [] : this.applyShortcuts()).map((a) => Shortcuts.normalize(a));
    // Solo bloquea el guardado un atajo que el usuario acaba de CAMBIAR y que el sistema rechaza.
    // Si uno que no cambió ya estaba ocupado por otra aplicación, el resto de ajustes (idioma,
    // fuente, colores…) se guarda igualmente.
    const changed = Shortcuts.GLOBAL_FIELDS.filter((f) => Shortcuts.normalize(next[f]) !== Shortcuts.normalize(previous[f]));
    const field = changed.find((f) => failed.includes(Shortcuts.normalize(next[f])));
    if (field) {
      this.settings.update(previous);
      this.applyShortcuts();
      return { ok: false, field, errorKey: 'shortcuts.error_register' };
    }
    return { ok: true, settings: toPublicSettings(next) };
  }

  register(router) {
    router.handle(INVOKE.SETTINGS_GET, [], () => toPublicSettings(this.settings.get()), { rejected: {} });
    router.handle(INVOKE.SETTINGS_DEFAULTS, [], () => toPublicSettings(sanitizeSettings({}, DEFAULT_SETTINGS)), { rejected: {} });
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
