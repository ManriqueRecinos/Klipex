'use strict';

/**
 * Constantes de la aplicación. Un único lugar para valores que antes estaban
 * repartidos (y duplicados) por main.js, updater.js y las vistas.
 */

const REPOSITORY = Object.freeze({ owner: 'ManriqueRecinos', name: 'Klipex' });

const SUPPORTED_LANGUAGES = Object.freeze(['es', 'en', 'pt', 'de']);

const TOOL_IDS = Object.freeze(['select', 'arrow', 'line', 'rect', 'pen', 'highlight', 'text', 'step', 'blur']);

const DEFAULT_SETTINGS = Object.freeze({
  captureShortcut: 'Alt+S',
  fullScreenShortcut: 'CommandOrControl+Shift+S',
  queueShortcut: 'Alt+LeftClick',
  videoScreenShortcut: 'CommandOrControl+Shift+V',
  videoRegionShortcut: 'Alt+V',
  language: 'es',
  fontFamily: 'Arial, Helvetica, sans-serif',
  videoSettings: Object.freeze({ resolution: '1080p', fps: 30, bitrate: 'medium', audio: 'none' }),
  toolShortcuts: Object.freeze({
    select: 'V', arrow: '1', line: 'L', rect: '2', pen: '3', highlight: 'H', text: '4', step: '5', blur: '6'
  }),
  customColors: Object.freeze([
    Object.freeze({ name: 'Info', hex: '#3b82f6' }),
    Object.freeze({ name: 'Secundario', hex: '#93c5fd' }),
    Object.freeze({ name: 'Crítico', hex: '#ef4444' }),
    Object.freeze({ name: 'Alerta', hex: '#eab308' }),
    Object.freeze({ name: 'Oscuro', hex: '#1e293b' })
  ]),
  captureOptions: Object.freeze({ showDimensions: true, showCrosshair: true, hideToolbarOnCapture: true }),
  // Actualizaciones: por privacidad no se busca nada sin acción del usuario.
  autoCheckUpdates: false,
  skippedVersion: null,
  lastUpdateCheckAt: null
});

const LIMITS = Object.freeze({
  maxImageDataUrlLength: 80 * 1024 * 1024,
  maxQueueItems: 30,
  maxSettingsFileBytes: 256 * 1024,
  maxVideoBytes: 2 * 1024 * 1024 * 1024,
  maxOcrMillis: 20000
});

const UPDATE = Object.freeze({
  installerAssetName: 'Klipex-Setup.exe',
  manifestAssetName: 'latest.json',
  signatureAssetName: 'latest.json.sig',
  deltaAssetName: 'Klipex-Delta.bin',
  autoCheckIntervalMs: 12 * 60 * 60 * 1000,
  maxMetadataBytes: 1024 * 1024,
  maxInstallerBytes: 250 * 1024 * 1024,
  maxNotesChars: 4000
});

module.exports = { REPOSITORY, SUPPORTED_LANGUAGES, TOOL_IDS, DEFAULT_SETTINGS, LIMITS, UPDATE };
