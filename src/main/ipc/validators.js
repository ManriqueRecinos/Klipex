'use strict';

const { LIMITS } = require('../config/constants');

/**
 * Validadores de argumentos IPC (puros). Cada uno devuelve true/false.
 */
const PNG_PREFIX = 'data:image/png;base64,';
const BASE64_TAIL_RE = /^[A-Za-z0-9+/]*={0,2}$/;
const QUEUE_ID_RE = /^[A-Za-z0-9-]{1,64}$/;
const VIDEO_ID_RE = /^klipex-[A-Za-z0-9-]{1,80}\.webm$/;
const SOURCE_ID_RE = /^[\w:.-]{1,128}$/;
const SETTINGS_TABS = Object.freeze(['general', 'shortcuts', 'video', 'colors', 'report']);
const EMAIL_RE = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}$/;
const str = (value, max, required) => (typeof value === 'string' ? value.length <= max && (!required || value.trim().length > 0) : !required && (value === undefined || value === null));
const UPDATE_ACTIONS = Object.freeze(['install', 'retry', 'recheck', 'cancel', 'skip', 'later', 'close', 'github']);

const v = {
  pngDataUrl: (value) =>
    typeof value === 'string' &&
    value.startsWith(PNG_PREFIX) &&
    value.length > PNG_PREFIX.length + 8 &&
    value.length <= LIMITS.maxImageDataUrlLength &&
    BASE64_TAIL_RE.test(value.slice(PNG_PREFIX.length).slice(-64)),
  queueId: (value) => typeof value === 'string' && QUEUE_ID_RE.test(value),
  videoId: (value) => typeof value === 'string' && VIDEO_ID_RE.test(value),
  sourceId: (value) => typeof value === 'string' && SOURCE_ID_RE.test(value),
  boolean: (value) => typeof value === 'boolean',
  optionalBoolean: (value) => value === undefined || typeof value === 'boolean',
  settingsTab: (value) => value === undefined || value === null || SETTINGS_TABS.includes(value),
  updateAction: (value) => UPDATE_ACTIONS.includes(value),
  videoExtension: (value) => value === undefined || value === 'webm' || value === 'mp4',
  plainObject: (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value),
  text: (value) => typeof value === 'string' && value.length <= 1024 * 1024,
  region: (value) =>
    Boolean(value) &&
    typeof value === 'object' &&
    ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(value[k]) && Math.abs(value[k]) <= 100000) &&
    value.w >= 1 &&
    value.h >= 1,
  videoBuffer: (value) =>
    value === null || (value instanceof ArrayBuffer && value.byteLength > 0 && value.byteLength <= LIMITS.maxVideoBytes),
  bugReport: (value) =>
    Boolean(value) && typeof value === 'object' && !Array.isArray(value) &&
    str(value.title, 120, true) && str(value.description, 5000, true) && str(value.steps, 5000, false) &&
    (value.contact === undefined || value.contact === '' || (typeof value.contact === 'string' && EMAIL_RE.test(value.contact))) &&
    Array.isArray(value.images) && value.images.length <= 5 && value.images.every((img) => v.pngDataUrl(img) && img.length <= 25 * 1024 * 1024),
  requiredVideoBuffer: (value) => value instanceof ArrayBuffer && value.byteLength > 0 && value.byteLength <= LIMITS.maxVideoBytes
};

module.exports = { validators: v, SETTINGS_TABS, UPDATE_ACTIONS };
