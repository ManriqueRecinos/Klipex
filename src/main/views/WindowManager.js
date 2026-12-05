'use strict';

/**
 * Registro de ventanas con nombre. Centraliza la creación segura (preload,
 * aislamiento de contexto, sandbox) y la carga de vistas desde el catálogo de
 * rutas, de modo que ningún controlador construye rutas a archivos HTML.
 */
class WindowManager {
  constructor({ BrowserWindow, paths, appVersion, devTools = false }) {
    Object.assign(this, { BrowserWindow, paths, appVersion, devTools });
    this.windows = new Map();
  }

  webPreferences(extra = {}) {
    return {
      preload: this.paths.preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      spellcheck: false,
      devTools: this.devTools,
      additionalArguments: [`--app-version=${this.appVersion}`],
      ...extra
    };
  }

  get(name) {
    const win = this.windows.get(name);
    return win && !win.isDestroyed() ? win : null;
  }

  isOpen(name) {
    return this.get(name) !== null;
  }

  /** Crea (o reemplaza) la ventana `name` y carga la vista `view`. */
  open(name, { view = name, query, options = {}, webPreferences = {}, replace = true } = {}) {
    const existing = this.get(name);
    if (existing && !replace) return existing;
    if (existing) existing.destroy();
    const win = new this.BrowserWindow({
      icon: this.paths.appIcon,
      ...options,
      webPreferences: this.webPreferences(webPreferences)
    });
    this.windows.set(name, win);
    win.on('closed', () => {
      if (this.windows.get(name) === win) this.windows.delete(name);
    });
    this.load(win, view, query);
    return win;
  }

  load(win, view, query) {
    return win.loadFile(this.paths.view(view), query ? { query } : undefined);
  }

  focus(name) {
    const win = this.get(name);
    if (!win) return false;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    return true;
  }

  close(name) {
    const win = this.get(name);
    if (win) win.close();
  }

  /** Nombre de la ventana que envió el evento IPC (o null). */
  nameOf(webContents) {
    for (const [name, win] of this.windows) {
      if (!win.isDestroyed() && win.webContents === webContents) return name;
    }
    return null;
  }

  send(name, channel, ...args) {
    const win = this.get(name);
    if (win) win.webContents.send(channel, ...args);
  }

  broadcast(channel, payload) {
    for (const win of this.windows.values()) {
      if (!win.isDestroyed()) win.webContents.send(channel, payload);
    }
  }
}

module.exports = { WindowManager };
