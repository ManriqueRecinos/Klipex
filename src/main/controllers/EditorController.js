'use strict';

const { SEND, INVOKE, EVENTS } = require('../ipc/channels');
const { validators: v } = require('../ipc/validators');
const { windowOptions } = require('../views/windowOptions');

/** Editor de imágenes: abrir, controles de ventana, copiar y guardar. */
class EditorController {
  constructor({ windows, queue, images }) {
    Object.assign(this, { windows, queue, images });
  }

  /** Abre el editor con una captura nueva (`dataUrl`) o un elemento existente de la cola. */
  open(dataUrl, existingItem = null) {
    const item = existingItem || (dataUrl ? this.queue.add(dataUrl) : { id: null, dataUrl: null });
    const existing = this.windows.get('editor');
    if (existing) {
      if (item.dataUrl) existing.webContents.send(EVENTS.SCREENSHOT_CAPTURED, item.dataUrl, item.id);
      existing.webContents.send(EVENTS.QUEUE_UPDATED, this.queue.list());
      this.windows.focus('editor');
      return;
    }
    const win = this.windows.open('editor', { options: windowOptions.editor() });
    win.maximize();
    win.webContents.once('did-finish-load', () => {
      win.webContents.send(EVENTS.SCREENSHOT_CAPTURED, item.dataUrl, item.id);
      win.webContents.send(EVENTS.QUEUE_UPDATED, this.queue.list());
    });
  }

  openLatest() {
    if (this.windows.focus('editor')) return;
    const latest = this.queue.latest();
    this.open(latest ? latest.dataUrl : null, latest);
  }

  register(router) {
    const editorOnly = { from: ['editor'] };
    router.on(SEND.CLOSE_EDITOR, [], () => this.windows.close('editor'), editorOnly);
    router.on(SEND.EDITOR_MINIMIZE, [], () => this.windows.get('editor')?.minimize(), editorOnly);
    router.on(SEND.EDITOR_MAXIMIZE, [], () => {
      const win = this.windows.get('editor');
      if (win) (win.isMaximized() ? win.unmaximize() : win.maximize());
    }, editorOnly);
    router.on(SEND.EDITOR_OPEN, [], () => this.openLatest());

    router.handle(INVOKE.COPY_IMAGE, [v.pngDataUrl], (_e, dataUrl) => {
      this.images.copyImage(dataUrl);
      return { ok: true };
    });
    router.handle(INVOKE.SAVE_IMAGE, [v.pngDataUrl], (event, dataUrl) =>
      this.images.savePng(dataUrl, this.windows.get(this.windows.nameOf(event.sender)) || undefined));
    router.handle(INVOKE.COPY_TEXT, [v.text], (_e, text) => {
      this.images.copyText(text);
      return { ok: true };
    });
  }
}

module.exports = { EditorController };
