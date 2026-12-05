'use strict';

const { DEFAULT_SETTINGS, SUPPORTED_LANGUAGES, TOOL_IDS } = require('../config/constants');

/**
 * Esquema y saneamiento de ajustes. Funciones puras: no tocan disco ni Electron,
 * por eso se prueban directamente con node:test.
 */

const ACCELERATOR_RE = /^[A-Za-z0-9+\-=,.;'/[\]\\`]{1,64}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const FONT_RE = /^[\w\s,'"-]{1,120}$/;

const pick = (value, ok, fallback) => (ok(value) ? value : fallback);
const isAccelerator = (v) => typeof v === 'string' && ACCELERATOR_RE.test(v.trim());

function sanitizeVideoSettings(raw, base) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    resolution: pick(src.resolution, (v) => ['720p', '1080p', '1440p', '2160p', 'native'].includes(v), base.resolution),
    fps: pick(Number(src.fps), (v) => [15, 24, 30, 60].includes(v), base.fps),
    bitrate: pick(src.bitrate, (v) => ['low', 'medium', 'high'].includes(v), base.bitrate),
    audio: pick(src.audio, (v) => ['none', 'system', 'mic', 'both'].includes(v), base.audio)
  };
}

function sanitizeToolShortcuts(raw, base) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const id of TOOL_IDS) {
    out[id] = isAccelerator(src[id]) ? src[id].trim() : base[id];
  }
  return out;
}

function sanitizeColors(raw, base) {
  if (!Array.isArray(raw) || raw.length === 0) return base.map((c) => ({ ...c }));
  const colors = raw
    .slice(0, 12)
    .filter((c) => c && HEX_RE.test(c.hex))
    .map((c) => ({ hex: c.hex.toLowerCase(), name: String(c.name || 'Color').slice(0, 40) }));
  return colors.length ? colors : base.map((c) => ({ ...c }));
}

function sanitizeCaptureOptions(raw, base) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const key of Object.keys(base)) out[key] = typeof src[key] === 'boolean' ? src[key] : base[key];
  return out;
}

/** Devuelve un objeto de ajustes completo y válido a partir de `raw` sobre `base`. */
function sanitizeSettings(raw, base = DEFAULT_SETTINGS) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const accel = (key) => (isAccelerator(src[key]) ? src[key].trim() : base[key]);
  return {
    captureShortcut: accel('captureShortcut'),
    fullScreenShortcut: accel('fullScreenShortcut'),
    queueShortcut: accel('queueShortcut'),
    videoScreenShortcut: accel('videoScreenShortcut'),
    videoRegionShortcut: accel('videoRegionShortcut'),
    language: pick(src.language, (v) => SUPPORTED_LANGUAGES.includes(v), base.language),
    fontFamily: pick(src.fontFamily, (v) => typeof v === 'string' && FONT_RE.test(v.trim()), base.fontFamily).trim(),
    videoSettings: sanitizeVideoSettings(src.videoSettings, base.videoSettings),
    toolShortcuts: sanitizeToolShortcuts(src.toolShortcuts, base.toolShortcuts),
    customColors: sanitizeColors(src.customColors, base.customColors),
    captureOptions: sanitizeCaptureOptions(src.captureOptions, base.captureOptions),
    autoCheckUpdates: typeof src.autoCheckUpdates === 'boolean' ? src.autoCheckUpdates : base.autoCheckUpdates,
    skippedVersion: pick(src.skippedVersion, (v) => v === null || (typeof v === 'string' && SEMVER_RE.test(v)), base.skippedVersion),
    lastUpdateCheckAt: pick(src.lastUpdateCheckAt, (v) => v === null || (typeof v === 'string' && !Number.isNaN(Date.parse(v))), base.lastUpdateCheckAt)
  };
}

/** Claves que la vista de ajustes puede cambiar (las de actualización solo las cambia el proceso principal). */
const RENDERER_EDITABLE_KEYS = Object.freeze([
  'captureShortcut', 'fullScreenShortcut', 'queueShortcut', 'videoScreenShortcut', 'videoRegionShortcut',
  'language', 'fontFamily', 'videoSettings', 'toolShortcuts', 'customColors', 'captureOptions', 'autoCheckUpdates'
]);

/** Vista pública de los ajustes (lo que se envía a los renderers). */
function toPublicSettings(settings) {
  const out = {};
  for (const key of RENDERER_EDITABLE_KEYS) out[key] = settings[key];
  return JSON.parse(JSON.stringify(out));
}

module.exports = { sanitizeSettings, toPublicSettings, RENDERER_EDITABLE_KEYS, isAccelerator };
