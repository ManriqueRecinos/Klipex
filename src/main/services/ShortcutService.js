'use strict';

/**
 * Registro de atajos globales. Separa los atajos permanentes (captura/video) de
 * los temporales de la barra de grabación (F9/F10/F11/Esc).
 */
class ShortcutService {
  constructor({ globalShortcut }) {
    this.globalShortcut = globalShortcut;
    this.permanent = new Map();
    this.temporary = new Map();
    this.paused = false;
  }

  /** Reemplaza los atajos permanentes. Devuelve las combinaciones que fallaron. */
  setPermanent(bindings) {
    for (const accel of this.permanent.keys()) this.safeUnregister(accel);
    this.permanent = new Map(bindings.filter(([accel]) => Boolean(accel)));
    return this.paused ? [] : this.registerAll(this.permanent);
  }

  registerAll(map) {
    const failed = [];
    for (const [accel, handler] of map) {
      let ok = false;
      try {
        ok = this.globalShortcut.register(accel, handler);
      } catch (_err) {
        ok = false;
      }
      if (!ok) failed.push(accel);
    }
    return failed;
  }

  safeUnregister(accel) {
    try {
      this.globalShortcut.unregister(accel);
    } catch (_err) {
      // ignore
    }
  }

  pause() {
    this.paused = true;
    for (const accel of this.permanent.keys()) this.safeUnregister(accel);
  }

  resume() {
    if (!this.paused) return [];
    this.paused = false;
    return this.registerAll(this.permanent);
  }

  setTemporary(bindings) {
    this.clearTemporary();
    this.temporary = new Map(bindings);
    this.registerAll(this.temporary);
  }

  clearTemporary() {
    for (const accel of this.temporary.keys()) this.safeUnregister(accel);
    this.temporary.clear();
  }

  dispose() {
    this.globalShortcut.unregisterAll();
  }
}

module.exports = { ShortcutService };
