'use strict';

const { pathToFileURL } = require('url');

/**
 * Registro de handlers IPC con dos comprobaciones obligatorias:
 *  1. El remitente es una vista de la app (file:// dentro de src/renderer).
 *  2. Los argumentos superan sus validadores (o la llamada se descarta).
 * Opcionalmente `from` restringe qué ventanas pueden usar el canal.
 */
class IpcRouter {
  constructor({ ipcMain, rendererDir, windows }) {
    this.ipcMain = ipcMain;
    this.windows = windows;
    this.prefix = pathToFileURL(rendererDir).href.replace(/\/?$/, '/');
    this.registered = [];
  }

  isTrusted(event, from) {
    try {
      const frame = event.senderFrame;
      if (!frame || frame.parent) return false;
      if (!String(frame.url || '').startsWith(this.prefix)) return false;
      if (from && !from.includes(this.windows.nameOf(event.sender))) return false;
      return true;
    } catch (_err) {
      return false;
    }
  }

  static argsValid(args, validators) {
    if (args.length > validators.length) return false;
    return validators.every((check, i) => check(args[i]));
  }

  on(channel, validators, handler, { from } = {}) {
    this.ipcMain.on(channel, (event, ...args) => {
      if (!this.isTrusted(event, from) || !IpcRouter.argsValid(args, validators)) return;
      Promise.resolve()
        .then(() => handler(event, ...args))
        .catch((err) => console.error(`[ipc] ${channel}:`, err));
    });
    this.registered.push(channel);
  }

  handle(channel, validators, handler, { from, rejected = { ok: false, error: 'Solicitud no válida.' } } = {}) {
    this.ipcMain.handle(channel, async (event, ...args) => {
      if (!this.isTrusted(event, from) || !IpcRouter.argsValid(args, validators)) return rejected;
      try {
        return await handler(event, ...args);
      } catch (err) {
        console.error(`[ipc] ${channel}:`, err);
        return { ok: false, error: err.message };
      }
    });
    this.registered.push(channel);
  }
}

module.exports = { IpcRouter };
