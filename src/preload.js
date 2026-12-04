const { contextBridge, ipcRenderer } = require('electron');

const versionArg = process.argv.find((arg) => arg.startsWith('--app-version='));
const rawVersion = versionArg ? versionArg.slice('--app-version='.length).trim() : '';
const version = /^\d+\.\d+\.\d+/.test(rawVersion) ? rawVersion : '1.0.0';

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  version,
  triggerCapture: () => ipcRenderer.send('trigger-capture'),
  checkForUpdates: () => ipcRenderer.send('check-updates'),
  minimizeToolbar: () => ipcRenderer.send('minimize-toolbar'),
  quitApp: () => ipcRenderer.send('quit-app'),
  closeEditor: () => ipcRenderer.send('close-editor'),
  windowMinimize: () => ipcRenderer.send('editor-minimize'),
  windowMaximize: () => ipcRenderer.send('editor-maximize'),
  copyImage: (dataUrl) => ipcRenderer.invoke('copy-image', dataUrl),
  saveImage: (dataUrl) => ipcRenderer.invoke('save-image', dataUrl),
  extractTextOcr: (dataUrl) => ipcRenderer.invoke('ocr:extract', dataUrl),
  onScreenshotCaptured: (callback) => {
    ipcRenderer.on('screenshot-captured', (_event, dataUrl, itemId) => callback(dataUrl, itemId));
  },
  onCropInit: (callback) => {
    ipcRenderer.on('crop-init', (_event, dataUrl) => {
      if (
        typeof dataUrl === 'string' &&
        (dataUrl.startsWith('data:image/png;base64,') || dataUrl.startsWith('data:image/jpeg;base64,'))
      ) {
        callback(dataUrl);
      }
    });
  },
  notifyCropReady: () => ipcRenderer.send('crop-ready'),
  completeCrop: (dataUrl) => ipcRenderer.send('crop-complete', dataUrl),
  cancelCrop: () => ipcRenderer.send('crop-cancel'),
  addToQueue: (dataUrl) => ipcRenderer.send('queue-add', dataUrl),
  removeFromQueue: (id) => ipcRenderer.send('queue-remove', id),
  clearQueue: () => ipcRenderer.send('queue-clear'),
  onQueueUpdated: (callback) => {
    ipcRenderer.on('queue-updated', (_event, items) => callback(items));
  },
  onPickerInit: (callback) => {
    ipcRenderer.on('picker-init', (_event, screens) => callback(screens));
  },
  selectDisplay: (sourceId) => ipcRenderer.send('picker-select', sourceId),
  cancelPicker: () => ipcRenderer.send('picker-cancel'),
  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial) => ipcRenderer.invoke('settings:update', partial),
  openSettings: (tab, singleMode = false) => ipcRenderer.send('settings:open', tab, Boolean(singleMode)),
  pauseGlobalShortcuts: (paused) => ipcRenderer.send('settings:pause-shortcuts', Boolean(paused)),
  onSettingsUpdated: (callback) => {
    ipcRenderer.on('settings:updated', (_event, settings) => callback(settings));
  },
  // Queue Carousel
  listQueue: () => ipcRenderer.invoke('queue:list'),
  openQueue: () => ipcRenderer.send('queue:open'),
  openEditor: () => ipcRenderer.send('editor:open'),
  editQueueItem: (id) => ipcRenderer.invoke('queue:edit', id),
  removeQueueItem: (id) => ipcRenderer.invoke('queue:remove', id),
  // Video Recording
  startVideoScreen: () => ipcRenderer.send('video:start-screen'),
  startVideoRegion: () => ipcRenderer.send('video:start-region'),
  beginPendingVideo: () => ipcRenderer.send('video:begin-now'),
  pauseVideo: () => ipcRenderer.send('video:pause'),
  selectVideoRegion: (region) => ipcRenderer.send('video:region-selected', region),
  cancelVideoRegion: () => ipcRenderer.send('video:region-cancel'),
  stopVideo: () => ipcRenderer.send('video:stop'),
  saveVideoRecording: (buffer) => ipcRenderer.invoke('video:save', buffer),
  saveVideoFinal: (cachePath, ext) => ipcRenderer.invoke('video:save-final', cachePath, ext),
  discardVideoCache: (cachePath) => ipcRenderer.invoke('video:discard', cachePath),
  openVideoEditor: (cachePath) => ipcRenderer.send('video:open-editor', cachePath),
  onVideoStatus: (callback) => {
    ipcRenderer.on('video:status', (_event, status) => callback(status));
  },
  onRecorderStart: (callback) => {
    ipcRenderer.on('recorder:start', (_event, opts) => callback(opts));
  },
  onRecorderPause: (callback) => {
    ipcRenderer.on('recorder:pause', () => callback());
  },
  onRecorderStop: (callback) => {
    ipcRenderer.on('recorder:stop', () => callback());
  },
  // Actualizaciones (ventana update.html)
  updateReady: () => ipcRenderer.send('update:ready'),
  updateAction: (action) => ipcRenderer.send('update:action', String(action)),
  onUpdateInit: (callback) => {
    ipcRenderer.on('update:init', (_event, info) => callback(info));
  },
  onUpdateState: (callback) => {
    ipcRenderer.on('update:state', (_event, state) => callback(state));
  }
});