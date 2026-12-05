'use strict';

const crypto = require('crypto');
const { EventEmitter } = require('events');
const { LIMITS } = require('../config/constants');

const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

/**
 * Modelo de la cola de capturas (en memoria). La persistencia se delega en un
 * repositorio inyectado (inversión de dependencias). Emite 'change' con la lista.
 */
class CaptureQueue extends EventEmitter {
  constructor({ repository = null, maxItems = LIMITS.maxQueueItems } = {}) {
    super();
    this.repository = repository;
    this.maxItems = maxItems;
    this.items = [];
  }

  static isValidId(id) {
    return typeof id === 'string' && ID_RE.test(id);
  }

  load() {
    if (this.repository) this.items = this.repository.load().slice(-this.maxItems);
    return this.list();
  }

  list() {
    return this.items.slice();
  }

  latest() {
    return this.items.length ? this.items[this.items.length - 1] : null;
  }

  find(id) {
    return this.items.find((item) => item.id === id) || null;
  }

  add(dataUrl) {
    const item = { id: `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`, dataUrl, createdAt: Date.now() };
    this.items.push(item);
    while (this.items.length > this.maxItems) this.items.shift();
    this.commit();
    return item;
  }

  remove(id) {
    const before = this.items.length;
    this.items = this.items.filter((item) => item.id !== id);
    if (this.items.length !== before) this.commit();
    return this.items.length !== before;
  }

  clear() {
    this.items = [];
    this.commit();
  }

  commit() {
    if (this.repository) {
      this.repository.save(this.items).catch((err) => console.error('[queue] Error al persistir:', err.message));
    }
    this.emit('change', this.list());
  }
}

module.exports = { CaptureQueue };
