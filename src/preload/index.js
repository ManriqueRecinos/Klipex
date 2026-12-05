'use strict';

/**
 * Puente seguro entre las vistas y el proceso principal.
 * Corre en sandbox: no puede hacer require de archivos locales, por eso los
 * nombres de canal se repiten aquí (tests/ipc-contract.test.js los compara con
 * src/main/ipc/channels.js). Ningún callback recibe el objeto `event` de Electron.
 */
const { contextBridge, ipcRenderer } = require('electron');

const versionArg = process.argv.find((arg) => arg.startsWith('--app-version='));
const rawVersion = versionArg ? versionArg.slice('--app-version='.length).trim() : '';
const version = /^\d+\.\d+\.\d+$/.test(rawVersion) ? rawVersion : '0.0.0';

const send = (channel) => (...args) => ipcRenderer.send(channel, ...args);
const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);
const listen = (channel) => (callback) => {
  if (typeof callback !== 'function') return () => {};
  const handler = (_event, ...args) => callback(...args);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

const isImageDataUrl = (value) =>
  typeof value === 'string' && (value.startsWith('data:image/png;base64,') || value.startsWith('data:image/jpeg;base64,'));

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  version,

  // Barra flotante / app
  triggerCapture: send('trigger-capture'),
  triggerFullScreen: send('trigger-fullscreen'),
  checkForUpdates: send('check-updates'),
  minimizeToolbar: send('minimize-toolbar'),
  quitApp: send('quit-app'),

  // Editor
  closeEditor: send('close-editor'),
  windowMinimize: send('editor-minimize'),
  windowMaximize: send('editor-maximize'),
  openEditor: send('editor:open'),
  copyImage: invoke('copy-image'),
  saveImage: invoke('save-image'),
  copyText: invoke('clipboard:write-text'),
  extractTextOcr: invoke('ocr:extract'),
  onScreenshotCaptured: listen('screenshot-captured'),

  // Recorte
  onCropInit: (callback) => listen('crop-init')((dataUrl) => {
    if (isImageDataUrl(dataUrl)) callback(dataUrl);
  }),
  notifyCropReady: send('crop-ready'),
  completeCrop: send('crop-complete'),
  cancelCrop: send('crop-cancel'),

  // Cola
  addToQueue: send('queue-add'),
  removeFromQueue: send('queue-remove'),
  clearQueue: send('queue-clear'),
  onQueueUpdated: listen('queue-updated'),
  listQueue: invoke('queue:list'),
  openQueue: send('queue:open'),
  editQueueItem: invoke('queue:edit'),
  removeQueueItem: invoke('queue:remove'),

  // Selector de pantallas
  onPickerInit: listen('picker-init'),
  selectDisplay: send('picker-select'),
  cancelPicker: send('picker-cancel'),

  // Ajustes
  getSettings: invoke('settings:get'),
  updateSettings: invoke('settings:update'),
  getDefaultSettings: invoke('settings:defaults'),
  submitBugReport: invoke('bug:submit'),
  openSettings: (tab, singleMode = false) => ipcRenderer.send('settings:open', tab || undefined, Boolean(singleMode)),
  pauseGlobalShortcuts: (paused) => ipcRenderer.send('settings:pause-shortcuts', Boolean(paused)),
  onSettingsUpdated: listen('settings:updated'),

  // Video
  startVideoScreen: send('video:start-screen'),
  startVideoRegion: send('video:start-region'),
  beginPendingVideo: send('video:begin-now'),
  pauseVideo: send('video:pause'),
  selectVideoRegion: send('video:region-selected'),
  cancelVideoRegion: send('video:region-cancel'),
  stopVideo: send('video:stop'),
  saveVideoRecording: invoke('video:save'),
  saveVideoFinal: (videoId, ext) => ipcRenderer.invoke('video:save-final', videoId, ext === 'mp4' ? 'mp4' : 'webm'),
  discardVideoCache: invoke('video:discard'),
  exportVideo: (buffer, ext) => ipcRenderer.invoke('video:export', buffer, ext === 'mp4' ? 'mp4' : 'webm'),
  openVideoEditor: send('video:open-editor'),
  videoUrl: (videoId) => `klipex-media://video/${encodeURIComponent(String(videoId || ''))}`,
  onVideoStatus: listen('video:status'),
  onRecorderStart: listen('recorder:start'),
  onRecorderPause: listen('recorder:pause'),
  onRecorderStop: listen('recorder:stop'),

  // Actualizaciones (vista update)
  updateReady: send('update:ready'),
  updateAction: (action) => ipcRenderer.send('update:action', String(action)),
  onUpdateInit: listen('update:init'),
  onUpdateState: listen('update:state')
});
