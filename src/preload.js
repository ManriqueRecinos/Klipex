const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  triggerCapture: () => ipcRenderer.send('trigger-capture'),
  minimizeToolbar: () => ipcRenderer.send('minimize-toolbar'),
  quitApp: () => ipcRenderer.send('quit-app'),
  closeEditor: () => ipcRenderer.send('close-editor'),
  copyImage: (dataUrl) => ipcRenderer.invoke('copy-image', dataUrl),
  saveImage: (dataUrl) => ipcRenderer.invoke('save-image', dataUrl),
  onScreenshotCaptured: (callback) => {
    ipcRenderer.on('screenshot-captured', (_event, dataUrl) => callback(dataUrl));
  }
});
