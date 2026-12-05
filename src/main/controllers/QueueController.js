'use strict';

const { SEND, INVOKE, EVENTS } = require('../ipc/channels');
const { validators: v } = require('../ipc/validators');
const { windowOptions } = require('../views/windowOptions');

/** Cola de capturas: IPC de la cola y difusión de cambios a todas las vistas. */
class QueueController {
  constructor({ windows, queue, editor }) {
    Object.assign(this, { windows, queue, editor });
    queue.on('change', (items) => windows.broadcast(EVENTS.QUEUE_UPDATED, items));
  }

  openWindow() {
    if (this.windows.focus('queue')) return;
    const win = this.windows.open('queue', { options: windowOptions.queue() });
    win.setMenuBarVisibility(false);
  }

  register(router) {
    router.on(SEND.QUEUE_ADD, [v.pngDataUrl], (_e, dataUrl) => this.queue.add(dataUrl));
    router.on(SEND.QUEUE_REMOVE, [v.queueId], (_e, id) => this.queue.remove(id));
    router.on(SEND.QUEUE_CLEAR, [], () => this.queue.clear());
    router.on(SEND.QUEUE_OPEN, [], () => this.openWindow());
    router.handle(INVOKE.QUEUE_LIST, [], () => this.queue.list(), { rejected: [] });
    router.handle(INVOKE.QUEUE_DELETE, [v.queueId], (_e, id) => {
      this.queue.remove(id);
      return true;
    }, { rejected: false });
    router.handle(INVOKE.QUEUE_EDIT, [v.queueId], (_e, id) => {
      const item = this.queue.find(id);
      if (!item) return false;
      this.windows.close('queue');
      this.editor.open(item.dataUrl, item);
      return true;
    }, { rejected: false });
  }
}

module.exports = { QueueController };
