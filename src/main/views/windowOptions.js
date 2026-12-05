'use strict';

/**
 * Opciones de BrowserWindow por vista (solo presentación, sin lógica).
 */
const isMac = process.platform === 'darwin';

const windowOptions = {
  splash: () => ({
    width: 380, height: 260, center: true, frame: false, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, alwaysOnTop: true,
    skipTaskbar: true, backgroundColor: '#081f2b'
  }),
  toolbar: (workArea) => {
    const width = 46;
    const height = 400;
    return {
      width, height,
      x: workArea.x + workArea.width - width - 16,
      y: workArea.y + Math.round((workArea.height - height) / 2),
      show: false, frame: false, transparent: true, backgroundColor: '#00000000', thickFrame: false,
      alwaysOnTop: true, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
      skipTaskbar: true, hasShadow: false
    };
  },
  editor: () => ({
    width: 1200, height: 800, minWidth: 800, minHeight: 600, frame: false,
    titleBarStyle: isMac ? 'hidden' : 'default',
    trafficLightPosition: isMac ? { x: 12, y: 10 } : undefined,
    backgroundColor: '#081f2b'
  }),
  crop: (bounds) => ({
    ...bounds, show: false, frame: false, transparent: false, backgroundColor: '#081f2b', alwaysOnTop: true,
    skipTaskbar: true, resizable: false, movable: false, fullscreenable: false, hasShadow: false,
    enableLargerThanScreen: true
  }),
  picker: () => ({
    width: 560, height: 360, frame: false, resizable: false, minimizable: false, maximizable: false,
    alwaysOnTop: true, backgroundColor: '#0f172a', title: 'Seleccionar pantalla'
  }),
  settings: () => ({
    width: 820, height: 620, minWidth: 680, minHeight: 520, resizable: true, minimizable: false, maximizable: false,
    title: 'Klipex', backgroundColor: '#081f2b'
  }),
  queue: () => ({
    width: 560, height: 230, resizable: true, minimizable: false, maximizable: false, alwaysOnTop: true,
    title: 'Klipex - Cola de capturas'
  }),
  recorder: () => ({ show: false }),
  recIndicator: (workArea) => ({
    width: 240, height: 44, x: workArea.x + Math.round((workArea.width - 240) / 2), y: workArea.y + 14,
    frame: false, transparent: true, alwaysOnTop: true, resizable: false, skipTaskbar: true, hasShadow: false
  }),
  videoRegion: (bounds) => ({
    ...bounds, frame: false, transparent: true, alwaysOnTop: true, resizable: false, movable: false,
    fullscreen: true, skipTaskbar: true
  }),
  countdown: (point) => ({
    width: 180, height: 180, x: point.x, y: point.y, frame: false, transparent: true, alwaysOnTop: true,
    skipTaskbar: true, focusable: false, hasShadow: false
  }),
  videoPreview: () => ({ width: 760, height: 520, title: 'Klipex - Vista previa de video' }),
  videoEditor: () => ({ width: 1320, height: 820, minWidth: 980, minHeight: 640, title: 'Klipex - Editor de video', backgroundColor: '#0b0f14' }),
  update: () => ({
    width: 500, height: 460, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    show: false, alwaysOnTop: true, autoHideMenuBar: true, title: 'Klipex', backgroundColor: '#081f2b'
  })
};

module.exports = { windowOptions };
