const { contextBridge, ipcRenderer } = require('electron');
const { version } = require('../package.json');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  version,
  triggerCapture: () => ipcRenderer.send('trigger-capture'),
  minimizeToolbar: () => ipcRenderer.send('minimize-toolbar'),
  quitApp: () => ipcRenderer.send('quit-app'),
  closeEditor: () => ipcRenderer.send('close-editor'),
  windowMinimize: () => ipcRenderer.send('editor-minimize'),
  windowMaximize: () => ipcRenderer.send('editor-maximize'),
  copyImage: (dataUrl) => ipcRenderer.invoke('copy-image', dataUrl),
  saveImage: (dataUrl) => ipcRenderer.invoke('save-image', dataUrl),
  onScreenshotCaptured: (callback) => {
    ipcRenderer.on('screenshot-captured', (_event, dataUrl) => callback(dataUrl));
  },
  onCropInit: (callback) => {
    ipcRenderer.on('crop-init', (_event, dataUrl) => callback(dataUrl));
  },
  completeCrop: (dataUrl) => ipcRenderer.send('crop-complete', dataUrl),
  cancelCrop: () => ipcRenderer.send('crop-cancel'),
  onPickerInit: (callback) => {
    ipcRenderer.on('picker-init', (_event, screens) => callback(screens));
  },
  selectDisplay: (sourceId) => ipcRenderer.send('picker-select', sourceId),
  cancelPicker: () => ipcRenderer.send('picker-cancel')
});
