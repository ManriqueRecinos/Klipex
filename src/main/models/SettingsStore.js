'use strict';

const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { DEFAULT_SETTINGS, LIMITS } = require('../config/constants');
const { sanitizeSettings } = require('./settingsSchema');

/**
 * Modelo de ajustes persistidos en settings.json. Es la única fuente de verdad:
 * antes app y actualizador escribían el mismo archivo por separado y se pisaban.
 * Emite 'change' con el nuevo estado.
 */
class SettingsStore extends EventEmitter {
  constructor({ filePath, fsImpl = fs }) {
    super();
    this.filePath = filePath;
    this.fs = fsImpl;
    this.state = sanitizeSettings({});
  }

  load() {
    try {
      const stat = this.fs.lstatSync(this.filePath);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > LIMITS.maxSettingsFileBytes) {
        this.state = sanitizeSettings({});
        return this.get();
      }
      this.state = sanitizeSettings(JSON.parse(this.fs.readFileSync(this.filePath, 'utf8')), DEFAULT_SETTINGS);
    } catch (_err) {
      this.state = sanitizeSettings({});
    }
    return this.get();
  }

  get() {
    return JSON.parse(JSON.stringify(this.state));
  }

  /** Aplica cambios parciales (saneados) y persiste de forma atómica. */
  update(partial) {
    const merged = { ...this.state, ...(partial && typeof partial === 'object' ? partial : {}) };
    this.state = sanitizeSettings(merged, this.state);
    this.persist();
    this.emit('change', this.get());
    return this.get();
  }

  persist() {
    try {
      this.fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      this.fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), { encoding: 'utf8', mode: 0o600 });
      this.fs.renameSync(tmp, this.filePath);
    } catch (err) {
      console.error('[settings] No se pudo guardar settings.json:', err.message);
    }
  }
}

module.exports = { SettingsStore };
