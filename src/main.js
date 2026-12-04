const {
  app,
  BrowserWindow,
  ipcMain,
  desktopCapturer,
  screen,
  globalShortcut,
  clipboard,
  nativeImage,
  dialog,
  Tray,
  Menu,
  systemPreferences,
  shell,
  session
} = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { loadSettings, updateSettings, checkForUpdates } = require('./updater');

const isMac = process.platform === 'darwin';
const isWin = process.platform === 'win32';
const isHiddenStartup = process.argv.includes('--hidden');
const SPLASH_MIN_DURATION_MS = 1400;

let splashWindow = null;
let toolbarWindow = null;
let editorWindow = null;
let cropWindow = null;
let pickerWindow = null;
let settingsWindow = null;
let queueWindow = null;
let recorderWindow = null;
let recIndicatorWindow = null;
let videoRegionWindow = null;
let videoPreviewWindow = null;
let isRecordingVideo = false;
let isPausedVideo = false;
let pendingRecorderPayload = null;
let pendingVideoMode = null;
let tray = null;
let captureQueue = [];

const DEFAULT_SETTINGS = {
  captureShortcut: 'Alt+S',
  fullScreenShortcut: 'CommandOrControl+Shift+S',
  queueShortcut: 'Alt+LeftClick',
  videoScreenShortcut: 'CommandOrControl+Shift+V',
  videoRegionShortcut: 'Alt+V',
  language: 'es',
  fontFamily: 'Arial, Helvetica, sans-serif',
  videoSettings: {
    resolution: '1080p',
    fps: 30,
    bitrate: 'medium',
    audio: 'none'
  },
  toolShortcuts: {
    select: 'V',
    arrow: '1',
    line: 'L',
    rect: '2',
    pen: '3',
    highlight: 'H',
    text: '4',
    step: '5',
    blur: '6'
  },
  customColors: [
    { name: 'Info', hex: '#3b82f6' },
    { name: 'Secundario', hex: '#93c5fd' },
    { name: 'Crítico', hex: '#ef4444' },
    { name: 'Alerta', hex: '#eab308' },
    { name: 'Oscuro', hex: '#1e293b' }
  ],
  captureOptions: {
    showDimensions: true,
    showCrosshair: true,
    hideToolbarOnCapture: true
  }
};

let appSettings = { ...DEFAULT_SETTINGS, captureOptions: { ...DEFAULT_SETTINGS.captureOptions } };

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadAppSettings() {
  try {
    const raw = fs.readFileSync(getSettingsPath(), 'utf8');
    const parsed = JSON.parse(raw);
    appSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      captureOptions: {
        ...DEFAULT_SETTINGS.captureOptions,
        ...(parsed.captureOptions || {})
      }
    };
  } catch {
    appSettings = { ...DEFAULT_SETTINGS, captureOptions: { ...DEFAULT_SETTINGS.captureOptions } };
  }
}

async function saveAppSettings() {
  try {
    await fs.promises.writeFile(getSettingsPath(), JSON.stringify(appSettings, null, 2), 'utf8');
  } catch {
    // ignore write error
  }
}

function broadcastToAllWindows(channel, payload) {
  [toolbarWindow, editorWindow, cropWindow, settingsWindow, queueWindow, recIndicatorWindow].forEach((win) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  });
}

function broadcastQueueUpdated() {
  broadcastToAllWindows('queue-updated', captureQueue);
}

function registerCaptureShortcuts() {
  globalShortcut.unregisterAll();
  const full = appSettings.fullScreenShortcut || 'CommandOrControl+Shift+S';
  const region = appSettings.captureShortcut || 'Alt+S';
  const vScreen = appSettings.videoScreenShortcut || 'CommandOrControl+Shift+V';
  const vRegion = appSettings.videoRegionShortcut || 'Alt+V';
  const okFull = globalShortcut.register(full, () => startFullScreenCapture());
  const okRegion = globalShortcut.register(region, () => startRegionCapture());
  globalShortcut.register(vScreen, () => startVideoRecordingFlow('screen'));
  globalShortcut.register(vRegion, () => startVideoRecordingFlow('region'));
  return okFull && okRegion;
}

function pushToCaptureQueue(dataUrl) {
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dataUrl,
    createdAt: Date.now()
  };
  captureQueue.push(item);
  if (captureQueue.length > 30) {
    captureQueue.shift();
  }
  saveCaptureQueueToDisk();
  broadcastQueueUpdated();
  return item;
}

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.focus();
      return;
    }
    showToolbarWindow();
  });
}

function getAppIconPath() {
  return path.join(__dirname, '..', 'assets', 'logo.png');
}

function createWebPreferences() {
  return {
    preload: path.join(__dirname, 'preload.js'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    additionalArguments: [`--app-version=${app.getVersion()}`]
  };
}

function createSplashWindow() {
  if (splashWindow && !splashWindow.isDestroyed()) {
    return splashWindow;
  }

  splashWindow = new BrowserWindow({
    width: 380,
    height: 260,
    center: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#081f2b',
    icon: getAppIconPath(),
    webPreferences: createWebPreferences()
  });

  splashWindow.loadFile(path.join(__dirname, 'splash.html'));

  splashWindow.on('closed', () => {
    splashWindow = null;
  });

  return splashWindow;
}

function createToolbarWindow({ show = true } = {}) {
  if (toolbarWindow && !toolbarWindow.isDestroyed()) {
    if (show) {
      toolbarWindow.show();
      toolbarWindow.focus();
    }
    return Promise.resolve();
  }

  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  const toolbarWidth = 42;
  const toolbarHeight = 242;

  toolbarWindow = new BrowserWindow({
    width: toolbarWidth,
    height: toolbarHeight,
    x: width - toolbarWidth - 16,
    y: Math.round((height - toolbarHeight) / 2),
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    thickFrame: false,
    alwaysOnTop: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    icon: getAppIconPath(),
    webPreferences: createWebPreferences()
  });

  if (isMac) {
    toolbarWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    toolbarWindow.setAlwaysOnTop(true, 'floating');
  }

  const loadedPromise = new Promise((resolve) => {
    toolbarWindow.webContents.once('did-finish-load', () => {
      if (show && toolbarWindow && !toolbarWindow.isDestroyed()) {
        toolbarWindow.show();
      }
      resolve();
    });
  });

  toolbarWindow.loadFile(path.join(__dirname, 'toolbar.html'));

  toolbarWindow.on('closed', () => {
    toolbarWindow = null;
  });

  return loadedPromise;
}

function showToolbarWindow() {
  if (toolbarWindow && !toolbarWindow.isDestroyed()) {
    toolbarWindow.show();
    toolbarWindow.focus();
  } else {
    createToolbarWindow({ show: true });
  }
}

async function ensureMacScreenPermission() {
  if (!isMac) return true;
  const status = systemPreferences.getMediaAccessStatus('screen');
  if (status === 'granted') return true;

  const { response } = await dialog.showMessageBox({
    type: 'info',
    title: 'Permiso de Grabación de Pantalla requerido',
    message: 'ScreenShot necesita permiso para capturar tu pantalla en macOS.',
    detail: 'Abre Ajustes del Sistema → Privacidad y seguridad → Grabación de pantalla, activa ScreenShot y vuelve a intentarlo.',
    buttons: ['Abrir Ajustes del Sistema', 'Cancelar'],
    defaultId: 0,
    cancelId: 1
  });

  if (response === 0) {
    shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
  }
  return false;
}

function setupMacAppMenu() {
  if (!isMac) return;
  const template = [
    {
      label: app.name,
      submenu: [
        { role: 'about', label: 'Acerca de Klipex' },
        { type: 'separator' },
        { role: 'hide', label: 'Ocultar Klipex' },
        { role: 'hideOthers', label: 'Ocultar otros' },
        { role: 'unhide', label: 'Mostrar todo' },
        { type: 'separator' },
        { role: 'quit', label: 'Salir de Klipex' }
      ]
    },
    {
      label: 'Captura',
      submenu: [
        { label: 'Capturar recorte', accelerator: 'Alt+S', click: () => startRegionCapture() },
        { label: 'Capturar pantalla completa', accelerator: 'CommandOrControl+Shift+S', click: () => startFullScreenCapture() },
        { type: 'separator' },
        {
          label: 'Mostrar barra flotante',
          click: () => {
            if (toolbarWindow && !toolbarWindow.isDestroyed()) toolbarWindow.show();
            else createToolbarWindow();
          }
        }
      ]
    },
    {
      label: 'Edición',
      submenu: [
        { role: 'undo', label: 'Deshacer' },
        { role: 'redo', label: 'Rehacer' },
        { type: 'separator' },
        { role: 'copy', label: 'Copiar' },
        { role: 'selectAll', label: 'Seleccionar todo' }
      ]
    },
    {
      label: 'Ventana',
      submenu: [
        { role: 'minimize', label: 'Minimizar' },
        { role: 'zoom', label: 'Zoom' },
        { role: 'close', label: 'Cerrar ventana' }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function buildTrayIcon() {
  if (isMac) {
    const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="none" stroke="#000000" stroke-width="1.8"/><circle cx="8" cy="8" r="2.8" fill="#000000"/></svg>`;
    const icon = nativeImage.createFromDataURL(
      `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString('base64')}`
    );
    icon.setTemplateImage(true);
    return icon;
  }

  const logoPath = getAppIconPath();
  if (fs.existsSync(logoPath)) {
    const logoImg = nativeImage.createFromPath(logoPath);
    if (!logoImg.isEmpty()) {
      // logo.png (1024x1024) tiene ~22% de margen transparente: recortamos al contenido
      const { width: w, height: h } = logoImg.getSize();
      const inset = Math.round(w * 0.215);
      const cropped = logoImg.crop({ x: inset, y: inset, width: w - inset * 2, height: h - inset * 2 });
      const trayIcon = nativeImage.createEmpty();
      [[1, 16], [1.25, 20], [1.5, 24], [2, 32]].forEach(([scaleFactor, size]) => {
        trayIcon.addRepresentation({
          scaleFactor,
          buffer: cropped.resize({ width: size, height: size, quality: 'best' }).toPNG()
        });
      });
      return trayIcon;
    }
  }

  const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="#3499cb"/><circle cx="8" cy="8" r="3" fill="#ffffff"/></svg>`;
  return nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(fallbackSvg).toString('base64')}`
  );
}

function refreshTrayMenu() {
  if (!tray) return;

  const canConfigureLogin = (isWin || isMac) && app.isPackaged;
  const loginChecked = canConfigureLogin
    ? Boolean(app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin)
    : false;
  const settings = loadSettings();

  const menuTemplate = [
    {
      label: 'Mostrar barra flotante',
      click: () => showToolbarWindow()
    },
    { label: 'Capturar recorte (Alt+S)', click: () => startRegionCapture() },
    { label: 'Capturar pantalla (Ctrl+Shift+S)', click: () => startFullScreenCapture() },
    { label: 'Ver imágenes en cola', click: () => ipcMain.emit('queue:open', { sender: toolbarWindow?.webContents }) },
    { label: 'Configuraciones', click: () => ipcMain.emit('settings:open', { sender: toolbarWindow?.webContents }) },
    { type: 'separator' },
    {
      label: 'Buscar actualizaciones...',
      click: () => checkForUpdates({ manual: true })
    },
    {
      label: 'Buscar actualizaciones al iniciar',
      type: 'checkbox',
      checked: settings.autoCheckUpdates,
      click: (menuItem) => {
        updateSettings({ autoCheckUpdates: menuItem.checked });
        refreshTrayMenu();
      }
    }
  ];

  if (isWin || isMac) {
    menuTemplate.push(
      { type: 'separator' },
      {
        label: app.isPackaged ? 'Iniciar con el sistema' : 'Iniciar con el sistema (solo versión instalada)',
        type: 'checkbox',
        checked: loginChecked,
        enabled: canConfigureLogin,
        click: (menuItem) => {
          app.setLoginItemSettings({
            openAtLogin: menuItem.checked,
            args: ['--hidden']
          });
          refreshTrayMenu();
        }
      }
    );
  }

  menuTemplate.push(
    { type: 'separator' },
    { label: 'Salir', click: () => app.quit() }
  );

  tray.setContextMenu(Menu.buildFromTemplate(menuTemplate));
}

function createTray() {
  tray = new Tray(buildTrayIcon());
  tray.setToolTip(isMac ? 'Klipex (⌥S / ⌘⇧S)' : 'Klipex (Alt+S / Ctrl+Shift+S)');
  refreshTrayMenu();

  tray.on('click', () => {
    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.isVisible() ? toolbarWindow.hide() : showToolbarWindow();
    } else {
      showToolbarWindow();
    }
  });
}

async function captureScreen() {
  if (!(await ensureMacScreenPermission())) return;
  const wasToolbarVisible = Boolean(toolbarWindow && !toolbarWindow.isDestroyed() && toolbarWindow.isVisible());
  try {
    if (wasToolbarVisible) {
      toolbarWindow.hide();
      await new Promise((resolve) => setTimeout(resolve, 60));
    }

    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.size;
    const scaleFactor = primaryDisplay.scaleFactor || 1;

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: Math.round(width * scaleFactor),
        height: Math.round(height * scaleFactor)
      }
    });

    if (wasToolbarVisible && toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }

    if (!sources || sources.length === 0) {
      console.error('No screen sources found');
      return;
    }

    const primarySource = sources[0];
    const dataUrl = `data:image/jpeg;base64,${primarySource.thumbnail.toJPEG(95).toString('base64')}`;
    openEditorWindow(dataUrl);
  } catch (err) {
    console.error('Error capturing screen:', err);
    if (wasToolbarVisible && toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }
  }
}

function openEditorWindow(dataUrl, existingItem = null) {
  const item = existingItem || (dataUrl ? pushToCaptureQueue(dataUrl) : { id: null, dataUrl: null });

  if (editorWindow && !editorWindow.isDestroyed()) {
    if (item.dataUrl) {
      editorWindow.webContents.send('screenshot-captured', item.dataUrl, item.id);
    }
    editorWindow.webContents.send('queue-updated', captureQueue);
    if (editorWindow.isMinimized()) editorWindow.restore();
    editorWindow.show();
    editorWindow.focus();
    return;
  }

  editorWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    frame: false,
    titleBarStyle: isMac ? 'hidden' : 'default',
    trafficLightPosition: isMac ? { x: 12, y: 10 } : undefined,
    backgroundColor: '#081f2b',
    icon: getAppIconPath(),
    webPreferences: createWebPreferences()
  });

  editorWindow.maximize();
  editorWindow.loadFile(path.join(__dirname, 'editor.html'));

  editorWindow.webContents.once('did-finish-load', () => {
    editorWindow.webContents.send('screenshot-captured', item.dataUrl, item.id);
    editorWindow.webContents.send('queue-updated', captureQueue);
  });

  editorWindow.on('closed', () => {
    editorWindow = null;
  });
}

const APP_SRC_FILE_URL_PREFIX = pathToFileURL(path.resolve(__dirname) + path.sep).href;
const MAX_PNG_DATA_URL_LENGTH = 80 * 1024 * 1024; // 80 MB máx

function isTrustedSender(event) {
  try {
    const senderUrl = event?.senderFrame?.url || event?.sender?.getURL() || '';
    return senderUrl.startsWith(APP_SRC_FILE_URL_PREFIX);
  } catch (_err) {
    return false;
  }
}

function isValidPngDataUrl(dataUrl) {
  return (
    typeof dataUrl === 'string' &&
    dataUrl.startsWith('data:image/png;base64,') &&
    dataUrl.length > 22 &&
    dataUrl.length <= MAX_PNG_DATA_URL_LENGTH
  );
}

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-navigate', (event) => {
    event.preventDefault();
  });
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

if (hasSingleInstanceLock) {
  app.whenReady().then(async () => {
    // Bloquear todos los permisos web innecesarios y cualquier conexión saliente desde las vistas HTML
    session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
      const isRecorder = recorderWindow && !recorderWindow.isDestroyed() && wc === recorderWindow.webContents;
      callback(isRecorder && (permission === 'media' || permission === 'display-capture'));
    });
    session.defaultSession.setPermissionCheckHandler((wc, permission) => {
      const isRecorder = recorderWindow && !recorderWindow.isDestroyed() && wc === recorderWindow.webContents;
      return isRecorder && (permission === 'media' || permission === 'display-capture');
    });
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      const allowed = details.url.startsWith('file:') || details.url.startsWith('data:') || details.url.startsWith('devtools:');
      callback({ cancel: !allowed });
    });

    setupMacAppMenu();
    createTray();
    loadAppSettings();
    loadCaptureQueueFromDisk();
    registerCaptureShortcuts();

    if (isHiddenStartup) {
      await createToolbarWindow({ show: false });
    } else {
      createSplashWindow();
      const minSplashDelay = new Promise((resolve) => setTimeout(resolve, SPLASH_MIN_DURATION_MS));
      const toolbarReady = createToolbarWindow({ show: false });
      await Promise.all([toolbarReady, minSplashDelay]);
      if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.close();
      }
      showToolbarWindow();
    }

    setTimeout(() => {
      checkForUpdates({ manual: false });
    }, 10000);

    app.on('activate', () => {
      showToolbarWindow();
    });
  });
}

app.on('before-quit', () => {
  if (tray) {
    tray.destroy();
    tray = null;
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  // Keep ScreenShot alive in the System Tray across all platforms until explicit Quit.
});

// IPC Handlers
ipcMain.on('check-updates', (event) => {
  if (!isTrustedSender(event)) return;
  checkForUpdates({ manual: true });
});

ipcMain.on('trigger-capture', (event) => {
  if (!isTrustedSender(event)) return;
  startRegionCapture();
});

ipcMain.on('crop-complete', (event, dataUrl) => {
  if (!isTrustedSender(event) || !isValidPngDataUrl(dataUrl)) return;
  if (cropWindow && !cropWindow.isDestroyed()) {
    cropWindow.close();
  }
  openEditorWindow(dataUrl);
});

ipcMain.on('crop-cancel', (event) => {
  if (!isTrustedSender(event)) return;
  if (cropWindow && !cropWindow.isDestroyed()) {
    cropWindow.close();
  }
});

ipcMain.on('queue-add', (event, dataUrl) => {
  if (!isTrustedSender(event) || !isValidPngDataUrl(dataUrl)) return;
  pushToCaptureQueue(dataUrl);
});

ipcMain.on('queue-remove', (event, id) => {
  if (!isTrustedSender(event) || typeof id !== 'string') return;
  captureQueue = captureQueue.filter((item) => item.id !== id);
  saveCaptureQueueToDisk();
  broadcastQueueUpdated();
});

ipcMain.on('queue-clear', (event) => {
  if (!isTrustedSender(event)) return;
  captureQueue = [];
  saveCaptureQueueToDisk();
  broadcastQueueUpdated();
});

ipcMain.handle('settings:get', (event) => {
  if (!isTrustedSender(event)) return appSettings;
  return appSettings;
});

ipcMain.handle('settings:update', async (event, partial) => {
  if (!isTrustedSender(event) || !partial || typeof partial !== 'object') {
    return { ok: false, error: 'Invalid settings payload' };
  }
  const prevShortcut = appSettings.captureShortcut;
  const prevFullShortcut = appSettings.fullScreenShortcut;
  const nextSettings = {
    ...appSettings,
    language: ['es', 'en', 'pt', 'de'].includes(partial.language) ? partial.language : 'es',
    fontFamily: typeof partial.fontFamily === 'string' && partial.fontFamily.trim()
      ? partial.fontFamily.trim()
      : (appSettings.fontFamily || DEFAULT_SETTINGS.fontFamily),
    captureShortcut: typeof partial.captureShortcut === 'string' && partial.captureShortcut.trim()
      ? partial.captureShortcut.trim()
      : prevShortcut,
    fullScreenShortcut: typeof partial.fullScreenShortcut === 'string' && partial.fullScreenShortcut.trim()
      ? partial.fullScreenShortcut.trim()
      : prevFullShortcut,
    queueShortcut: typeof partial.queueShortcut === 'string' && partial.queueShortcut.trim()
      ? partial.queueShortcut.trim()
      : appSettings.queueShortcut,
    toolShortcuts: {
      ...(appSettings.toolShortcuts || DEFAULT_SETTINGS.toolShortcuts),
      ...(partial.toolShortcuts || {})
    },
    videoScreenShortcut: typeof partial.videoScreenShortcut === 'string' && partial.videoScreenShortcut.trim()
      ? partial.videoScreenShortcut.trim()
      : appSettings.videoScreenShortcut,
    videoRegionShortcut: typeof partial.videoRegionShortcut === 'string' && partial.videoRegionShortcut.trim()
      ? partial.videoRegionShortcut.trim()
      : appSettings.videoRegionShortcut,
    videoSettings: {
      ...(appSettings.videoSettings || DEFAULT_SETTINGS.videoSettings),
      ...(partial.videoSettings || {})
    },
    customColors: Array.isArray(partial.customColors) && partial.customColors.length
      ? partial.customColors
      : (appSettings.customColors || DEFAULT_SETTINGS.customColors),
    captureOptions: {
      ...appSettings.captureOptions,
      ...(partial.captureOptions || {})
    }
  };

  appSettings = nextSettings;
  if (nextSettings.captureShortcut !== prevShortcut || nextSettings.fullScreenShortcut !== prevFullShortcut) {
    const registered = registerCaptureShortcuts();
    if (!registered) {
      appSettings.captureShortcut = prevShortcut;
      appSettings.fullScreenShortcut = prevFullShortcut;
      registerCaptureShortcuts();
      return { ok: false, error: 'No se pudo registrar ese atajo.' };
    }
  }
  await saveAppSettings();
  broadcastToAllWindows('settings:updated', appSettings);
  return { ok: true, settings: appSettings };
});

ipcMain.on('settings:pause-shortcuts', (event, paused) => {
  if (!isTrustedSender(event)) return;
  if (paused) globalShortcut.unregisterAll();
  else registerCaptureShortcuts();
});

ipcMain.on('settings:open', (event, tab, singleMode = false) => {
  if (!isTrustedSender(event)) return;
  const targetTab = typeof tab === 'string' ? tab : 'general';
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.loadFile(path.join(__dirname, 'settings.html'), { query: { tab: targetTab, single: singleMode ? '1' : '0' } });
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }
  settingsWindow = new BrowserWindow({
    width: 420,
    height: 520,
    resizable: false,
    minimizable: false,
    maximizable: false,
    title: 'Klipex - Configuraciones',
    icon: getAppIconPath(),
    webPreferences: createWebPreferences()
  });
  settingsWindow.setMenuBarVisibility(false);
  settingsWindow.loadFile(path.join(__dirname, 'settings.html'), { query: { tab: targetTab, single: singleMode ? '1' : '0' } });
  settingsWindow.on('closed', () => {
    settingsWindow = null;
    registerCaptureShortcuts();
  });
});

ipcMain.handle('queue:list', (event) => {
  if (!isTrustedSender(event)) return [];
  return captureQueue;
});

ipcMain.on('queue:open', (event) => {
  if (!isTrustedSender(event)) return;
  if (queueWindow && !queueWindow.isDestroyed()) {
    queueWindow.show();
    queueWindow.focus();
    return;
  }
  queueWindow = new BrowserWindow({
    width: 560,
    height: 230,
    resizable: true,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    title: 'Klipex - Cola de capturas',
    icon: getAppIconPath(),
    webPreferences: createWebPreferences()
  });
  queueWindow.setMenuBarVisibility(false);
  queueWindow.loadFile(path.join(__dirname, 'queue.html'));
  queueWindow.on('closed', () => { queueWindow = null; });
});

ipcMain.on('editor:open', (event) => {
  if (!isTrustedSender(event)) return;
  if (editorWindow && !editorWindow.isDestroyed()) {
    editorWindow.show();
    editorWindow.focus();
    return;
  }
  const latest = captureQueue.length ? captureQueue[captureQueue.length - 1] : null;
  openEditorWindow(latest ? latest.dataUrl : null, latest);
});

ipcMain.handle('queue:edit', (event, id) => {
  if (!isTrustedSender(event) || typeof id !== 'string') return false;
  const item = captureQueue.find((q) => q.id === id);
  if (!item) return false;
  if (queueWindow && !queueWindow.isDestroyed()) {
    queueWindow.close();
  }
  openEditorWindow(item.dataUrl, item);
  return true;
});

ipcMain.handle('queue:remove', (event, id) => {
  if (!isTrustedSender(event) || typeof id !== 'string') return false;
  captureQueue = captureQueue.filter((item) => item.id !== id);
  saveCaptureQueueToDisk();
  broadcastQueueUpdated();
  return true;
});

ipcMain.on('picker-select', async (event, sourceId) => {
  if (!isTrustedSender(event) || typeof sourceId !== 'string' || sourceId.length > 128) return;
  if (pickerWindow && !pickerWindow.isDestroyed()) {
    pickerWindow.hide();
    pickerWindow.close();
    await new Promise((r) => setTimeout(r, 220));
  }
  if (pendingVideoMode === 'screen') {
    pendingVideoMode = null;
    await prepareVideoControlBar({
      sourceId,
      videoSettings: appSettings.videoSettings || DEFAULT_SETTINGS.videoSettings,
      region: null
    });
    return;
  }
  await captureDisplayBySourceId(sourceId);
});

ipcMain.on('picker-cancel', (event) => {
  if (!isTrustedSender(event)) return;
  if (pickerWindow && !pickerWindow.isDestroyed()) {
    pickerWindow.close();
  }
});

async function startRegionCapture() {
  if (!(await ensureMacScreenPermission())) return;
  const wasToolbarVisible = Boolean(toolbarWindow && !toolbarWindow.isDestroyed() && toolbarWindow.isVisible());
  try {
    if (wasToolbarVisible) {
      toolbarWindow.hide();
      await new Promise((resolve) => setTimeout(resolve, 60));
    }

    const cursorPoint = screen.getCursorScreenPoint();
    const targetDisplay = screen.getDisplayNearestPoint(cursorPoint);
    const { width, height, x, y } = targetDisplay.bounds;
    const scaleFactor = targetDisplay.scaleFactor || 1;

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: Math.round(width * scaleFactor),
        height: Math.round(height * scaleFactor)
      }
    });

    if (wasToolbarVisible && toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }

    const match = sources.find((s) => String(s.display_id) === String(targetDisplay.id)) || sources[0];
    if (!match || match.thumbnail.isEmpty()) {
      console.error('Empty screen thumbnail in startRegionCapture');
      return;
    }

    const dataUrl = `data:image/jpeg;base64,${match.thumbnail.toJPEG(95).toString('base64')}`;

    if (cropWindow && !cropWindow.isDestroyed()) {
      cropWindow.close();
    }

    cropWindow = new BrowserWindow({
      x,
      y,
      width,
      height,
      show: false,
      frame: false,
      transparent: false,
      backgroundColor: '#081f2b',
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      fullscreenable: false,
      hasShadow: false,
      enableLargerThanScreen: true,
      icon: getAppIconPath(),
      webPreferences: createWebPreferences()
    });

    if (isMac) {
      cropWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }
    cropWindow.setAlwaysOnTop(true, 'screen-saver');
    cropWindow.setBounds(targetDisplay.bounds);

    let cropShown = false;
    let fallbackTimer = null;
    const activeCropWin = cropWindow;

    const revealCropWindow = () => {
      if (cropShown) return;
      cropShown = true;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      ipcMain.removeListener('crop-ready', onCropReady);
      if (activeCropWin && !activeCropWin.isDestroyed()) {
        activeCropWin.show();
        activeCropWin.focus();
      }
    };

    const onCropReady = (event) => {
      if (activeCropWin && !activeCropWin.isDestroyed() && event.sender === activeCropWin.webContents) {
        revealCropWindow();
      }
    };

    ipcMain.on('crop-ready', onCropReady);

    cropWindow.webContents.on('before-input-event', (_event, input) => {
      if (input.type !== 'keyDown') return;
      const isEmergencyExit =
        (input.key === 'Escape' && (!cropShown || input.shift)) ||
        (input.key === 'F4' && input.alt);
      if (isEmergencyExit && activeCropWin && !activeCropWin.isDestroyed()) {
        activeCropWin.close();
      }
    });

    cropWindow.loadFile(path.join(__dirname, 'crop.html'));
    cropWindow.webContents.once('did-finish-load', () => {
      if (activeCropWin && !activeCropWin.isDestroyed()) {
        activeCropWin.webContents.send('crop-init', dataUrl);
        fallbackTimer = setTimeout(revealCropWindow, 350);
      }
    });
    cropWindow.on('closed', () => {
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      ipcMain.removeListener('crop-ready', onCropReady);
      if (cropWindow === activeCropWin) {
        cropWindow = null;
      }
    });
  } catch (err) {
    console.error('Error in startRegionCapture:', err);
    if (wasToolbarVisible && toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }
  }
}

async function startFullScreenCapture() {
  if (!(await ensureMacScreenPermission())) return;
  const displays = screen.getAllDisplays();
  if (displays.length <= 1) {
    await captureScreen();
    return;
  }

  const wasToolbarVisible = Boolean(toolbarWindow && !toolbarWindow.isDestroyed() && toolbarWindow.isVisible());
  try {
    if (wasToolbarVisible) {
      toolbarWindow.hide();
      await new Promise((resolve) => setTimeout(resolve, 150));
    }

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 420, height: 260 }
    });

    if (wasToolbarVisible && toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }

    const screenList = sources.map((s) => ({
      id: s.id,
      name: s.name,
      thumbnail: s.thumbnail.toDataURL()
    }));

    if (pickerWindow && !pickerWindow.isDestroyed()) {
      pickerWindow.close();
    }

    pickerWindow = new BrowserWindow({
      width: 560,
      height: 360,
      frame: false,
      resizable: false,
      alwaysOnTop: true,
      backgroundColor: '#0f172a',
      icon: getAppIconPath(),
      webPreferences: createWebPreferences()
    });

    pickerWindow.loadFile(path.join(__dirname, 'picker.html'));
    pickerWindow.webContents.once('did-finish-load', () => {
      pickerWindow.webContents.send('picker-init', screenList);
    });
    pickerWindow.on('closed', () => {
      pickerWindow = null;
    });
  } catch (err) {
    console.error('Error in startFullScreenCapture:', err);
    if (wasToolbarVisible && toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }
  }
}

async function captureDisplayBySourceId(sourceId) {
  const wasToolbarVisible = Boolean(toolbarWindow && !toolbarWindow.isDestroyed() && toolbarWindow.isVisible());
  try {
    if (wasToolbarVisible) {
      toolbarWindow.hide();
      await new Promise((resolve) => setTimeout(resolve, 60));
    }

    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.size;
    const scaleFactor = primaryDisplay.scaleFactor || 1;

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: Math.round(width * scaleFactor),
        height: Math.round(height * scaleFactor)
      }
    });

    if (wasToolbarVisible && toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }

    const target = sources.find((s) => s.id === sourceId) || sources[0];
    if (!target) return;
    openEditorWindow(`data:image/jpeg;base64,${target.thumbnail.toJPEG(95).toString('base64')}`);
  } catch (err) {
    console.error('Error capturing selected display:', err);
    if (wasToolbarVisible && toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }
  }
}

ipcMain.on('quit-app', (event) => {
  if (!isTrustedSender(event)) return;
  app.quit();
});

ipcMain.on('minimize-toolbar', (event) => {
  if (!isTrustedSender(event)) return;
  if (toolbarWindow && !toolbarWindow.isDestroyed()) {
    toolbarWindow.hide();
  }
});

ipcMain.on('close-editor', (event) => {
  if (!isTrustedSender(event)) return;
  if (editorWindow && !editorWindow.isDestroyed()) {
    editorWindow.close();
  }
});

ipcMain.on('editor-minimize', (event) => {
  if (!isTrustedSender(event)) return;
  if (editorWindow && !editorWindow.isDestroyed()) {
    editorWindow.minimize();
  }
});

ipcMain.on('editor-maximize', (event) => {
  if (!isTrustedSender(event)) return;
  if (editorWindow && !editorWindow.isDestroyed()) {
    editorWindow.isMaximized() ? editorWindow.unmaximize() : editorWindow.maximize();
  }
});

ipcMain.handle('copy-image', async (event, dataUrl) => {
  if (!isTrustedSender(event) || !isValidPngDataUrl(dataUrl)) {
    return { ok: false, error: 'Invalid image payload' };
  }
  try {
    const img = nativeImage.createFromDataURL(dataUrl);
    clipboard.writeImage(img);
    return { ok: true };
  } catch (err) {
    console.error('Failed to copy image:', err);
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('save-image', async (event, dataUrl) => {
  if (!isTrustedSender(event) || !isValidPngDataUrl(dataUrl)) {
    return { ok: false, error: 'Invalid image payload' };
  }
  try {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const defaultName = `Klipex-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;

    const klipexPicturesDir = path.join(app.getPath('pictures'), 'Klipex');
    fs.mkdirSync(klipexPicturesDir, { recursive: true });
    const parentWin = BrowserWindow.fromWebContents(event.sender) || (editorWindow && !editorWindow.isDestroyed() ? editorWindow : undefined);
    const { canceled, filePath } = await dialog.showSaveDialog(parentWin, {
      title: 'Guardar captura de pantalla',
      defaultPath: path.join(klipexPicturesDir, defaultName),
      filters: [{ name: 'PNG Image', extensions: ['png'] }]
    });

    if (canceled || !filePath) {
      return { ok: false, canceled: true };
    }

    const base64Data = dataUrl.slice('data:image/png;base64,'.length);
    fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
    return { ok: true, filePath };
  } catch (err) {
    console.error('Failed to save image:', err);
    return { ok: false, error: err.message };
  }
});

function openPickerWindow(screens) {
  if (pickerWindow && !pickerWindow.isDestroyed()) {
    pickerWindow.close();
  }
  pickerWindow = new BrowserWindow({
    width: 560,
    height: 360,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    title: 'Seleccionar pantalla',
    icon: getAppIconPath(),
    webPreferences: createWebPreferences()
  });
  pickerWindow.setMenuBarVisibility(false);
  pickerWindow.setContentProtection(true);
  pickerWindow.webContents.once('did-finish-load', () => {
    if (pickerWindow && !pickerWindow.isDestroyed()) {
      pickerWindow.webContents.send('picker-init', screens);
    }
  });
  pickerWindow.loadFile(path.join(__dirname, 'picker.html'));
  pickerWindow.on('closed', () => { pickerWindow = null; });
}

function ensureRecorderWindow() {
  if (recorderWindow && !recorderWindow.isDestroyed()) return Promise.resolve(recorderWindow);
  return new Promise((resolve) => {
    recorderWindow = new BrowserWindow({
      show: false,
      webPreferences: {
        ...createWebPreferences(),
        backgroundThrottling: false
      }
    });
    recorderWindow.webContents.on('console-message', (_e, level, msg) => {
      if (level >= 2) console.error('[RECORDER]', msg);
    });
    recorderWindow.webContents.once('did-finish-load', () => resolve(recorderWindow));
    recorderWindow.loadFile(path.join(__dirname, 'recorder.html'));
    recorderWindow.on('closed', () => { recorderWindow = null; });
  });
}

async function startVideoRecordingFlow(mode = 'screen') {
  if (isRecordingVideo) {
    if (recorderWindow && !recorderWindow.isDestroyed()) {
      recorderWindow.webContents.send('recorder:stop');
    }
    isRecordingVideo = false;
    hideRecIndicator();
    broadcastToAllWindows('video:status', { recording: false });
    return;
  }

  if (mode === 'region') {
    if (videoRegionWindow && !videoRegionWindow.isDestroyed()) {
      videoRegionWindow.close();
    }
    if (recIndicatorWindow && !recIndicatorWindow.isDestroyed()) {
      recIndicatorWindow.close();
    }
    const { width, height, x, y } = screen.getPrimaryDisplay().bounds;
    const regionWin = new BrowserWindow({
      width,
      height,
      x,
      y,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      resizable: false,
      movable: false,
      fullscreen: true,
      skipTaskbar: true,
      webPreferences: createWebPreferences()
    });
    regionWin.loadFile(path.join(__dirname, 'video-region.html'));
    ipcMain.once('video:region-selected', async (_ev, region) => {
      if (videoRegionWindow && !videoRegionWindow.isDestroyed()) {
        videoRegionWindow.setIgnoreMouseEvents(true);
        videoRegionWindow.setContentProtection(true);
      }
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      if (!sources || !sources.length) return;
      await prepareVideoControlBar({
        sourceId: sources[0].id,
        videoSettings: appSettings.videoSettings || DEFAULT_SETTINGS.videoSettings,
        region
      });
    });
    videoRegionWindow = regionWin;
    regionWin.on('closed', () => { videoRegionWindow = null; });
    ipcMain.once('video:region-cancel', () => {
      if (!regionWin.isDestroyed()) regionWin.close();
    });
    return;
  }

  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 320, height: 180 } });
  if (!sources || !sources.length) return;

  if (mode === 'screen' && sources.length > 1) {
    pendingVideoMode = 'screen';
    const screens = sources.map((s) => ({
      id: s.id,
      name: s.name,
      thumbnail: s.thumbnail.toDataURL()
    }));
    openPickerWindow(screens);
    return;
  }

  const source = sources[0];
  await prepareVideoControlBar({
    sourceId: source.id,
    videoSettings: appSettings.videoSettings || DEFAULT_SETTINGS.videoSettings,
    region: null
  });
}

async function prepareVideoControlBar(payload) {
  await ensureRecorderWindow();
  pendingRecorderPayload = payload;
  isRecordingVideo = false;
  isPausedVideo = false;
  showRecIndicator();
  globalShortcut.register('F9', () => beginPendingVideoNow());
  globalShortcut.register('F10', () => togglePauseVideo());
  globalShortcut.register('F11', () => {
    if (isRecordingVideo) startVideoRecordingFlow();
  });
  globalShortcut.register('Escape', () => {
    if (!isRecordingVideo && !isCountingDownVideo) hideRecIndicator();
  });
}

let isCountingDownVideo = false;
function beginPendingVideoNow() {
  if (!pendingRecorderPayload || isRecordingVideo || isCountingDownVideo) return;
  isCountingDownVideo = true;
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const reg = pendingRecorderPayload.region;
  const cdX = reg ? Math.round(reg.x + (reg.w - 180) / 2) : Math.round((width - 180) / 2);
  const cdY = reg ? Math.round(reg.y + (reg.h - 180) / 2) : Math.round((height - 180) / 2);
  const cdWin = new BrowserWindow({
    width: 180,
    height: 180,
    x: cdX,
    y: cdY,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false
  });
  cdWin.setAlwaysOnTop(true, 'screen-saver');
  cdWin.setIgnoreMouseEvents(true);
  cdWin.setContentProtection(true);
  const html = `<html><body style="margin:0;background:transparent;display:flex;align-items:center;justify-content:center;height:100vh;font-family:system-ui,sans-serif;font-size:110px;font-weight:800;color:#fff;text-shadow:0 4px 18px rgba(0,0,0,0.85);user-select:none;"><div id="n">3</div><script>let c=3;setInterval(()=>{c--;if(c>0)document.getElementById('n').textContent=c;},1000);</script></body></html>`;
  cdWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);

  broadcastToAllWindows('video:status', { countdown: 3 });
  setTimeout(() => {
    if (!cdWin.isDestroyed()) cdWin.close();
    isCountingDownVideo = false;
    if (!pendingRecorderPayload) return;
    isRecordingVideo = true;
    isPausedVideo = false;
    broadcastToAllWindows('video:status', { recording: true, paused: false });
    if (recorderWindow && !recorderWindow.isDestroyed()) {
      recorderWindow.webContents.send('recorder:start', pendingRecorderPayload);
    }
  }, 3000);
}

function togglePauseVideo() {
  if (!isRecordingVideo) return;
  isPausedVideo = !isPausedVideo;
  if (recorderWindow && !recorderWindow.isDestroyed()) {
    recorderWindow.webContents.send('recorder:pause');
  }
  broadcastToAllWindows('video:status', { recording: true, paused: isPausedVideo });
}

ipcMain.on('video:begin-now', (event) => {
  if (!isTrustedSender(event)) return;
  beginPendingVideoNow();
});

ipcMain.on('video:pause', (event) => {
  if (!isTrustedSender(event)) return;
  togglePauseVideo();
});

ipcMain.on('video:start-screen', (event) => {
  if (!isTrustedSender(event)) return;
  startVideoRecordingFlow('screen');
});

ipcMain.on('video:start-region', (event) => {
  if (!isTrustedSender(event)) return;
  startVideoRecordingFlow('region');
});

ipcMain.on('video:stop', (event) => {
  if (!isTrustedSender(event)) return;
  if (isRecordingVideo) startVideoRecordingFlow();
});

function showRecIndicator() {
  if (recIndicatorWindow && !recIndicatorWindow.isDestroyed()) {
    recIndicatorWindow.showInactive();
    return;
  }
  const { width } = screen.getPrimaryDisplay().workAreaSize;
  recIndicatorWindow = new BrowserWindow({
    width: 240,
    height: 44,
    x: Math.round((width - 240) / 2),
    y: 14,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: createWebPreferences()
  });
  recIndicatorWindow.setAlwaysOnTop(true, 'screen-saver');
  recIndicatorWindow.setContentProtection(true);
  recIndicatorWindow.loadFile(path.join(__dirname, 'rec-indicator.html'));
  recIndicatorWindow.on('closed', () => { recIndicatorWindow = null; });
}

function hideRecIndicator() {
  globalShortcut.unregister('F9');
  globalShortcut.unregister('F10');
  globalShortcut.unregister('F11');
  globalShortcut.unregister('Escape');
  pendingRecorderPayload = null;
  isPausedVideo = false;
  if (recIndicatorWindow && !recIndicatorWindow.isDestroyed()) {
    recIndicatorWindow.close();
  }
  if (videoRegionWindow && !videoRegionWindow.isDestroyed()) {
    videoRegionWindow.close();
  }
}

function openVideoPreviewWindow(cachePath) {
  if (videoPreviewWindow && !videoPreviewWindow.isDestroyed()) {
    videoPreviewWindow.close();
  }
  videoPreviewWindow = new BrowserWindow({
    width: 760,
    height: 520,
    title: 'Klipex - Vista previa de video',
    icon: getAppIconPath(),
    webPreferences: createWebPreferences()
  });
  videoPreviewWindow.setMenuBarVisibility(false);
  videoPreviewWindow.loadFile(path.join(__dirname, 'video-preview.html'), { query: { file: cachePath } });
  videoPreviewWindow.on('closed', () => { videoPreviewWindow = null; });
}

ipcMain.handle('video:save', async (event, arrayBuffer) => {
  if (!isTrustedSender(event)) return { ok: false };
  if (!arrayBuffer) {
    isRecordingVideo = false;
    hideRecIndicator();
    broadcastToAllWindows('video:status', { recording: false });
    dialog.showMessageBox({
      type: 'info',
      title: 'Klipex',
      message: 'No se ha capturado nada (grabación menor a 1 segundo).'
    });
    return { ok: false, tooShort: true };
  }
  const cacheDir = path.join(app.getPath('userData'), 'video-cache');
  await fs.promises.mkdir(cacheDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const cachePath = path.join(cacheDir, `klipex-${stamp}.webm`);
  await fs.promises.writeFile(cachePath, Buffer.from(arrayBuffer));
  isRecordingVideo = false;
  hideRecIndicator();
  broadcastToAllWindows('video:status', { recording: false, cachePath });
  openVideoPreviewWindow(cachePath);
  return { ok: true, cachePath };
});

ipcMain.handle('video:save-final', async (event, cachePath, ext = 'webm') => {
  if (!isTrustedSender(event) || typeof cachePath !== 'string') return { ok: false };
  const safeExt = ext === 'mp4' ? 'mp4' : 'webm';
  const defaultDir = path.join(app.getPath('videos'), 'Klipex');
  await fs.promises.mkdir(defaultDir, { recursive: true });
  const baseName = path.basename(cachePath, path.extname(cachePath)) + `.${safeExt}`;
  const { canceled, filePath } = await dialog.showSaveDialog({
    defaultPath: path.join(defaultDir, baseName),
    filters: [{ name: `Video ${safeExt.toUpperCase()}`, extensions: [safeExt] }]
  });
  if (canceled || !filePath) return { ok: false };
  await fs.promises.copyFile(cachePath, filePath);
  await fs.promises.unlink(cachePath).catch(() => {});
  shell.showItemInFolder(filePath);
  return { ok: true, filePath };
});

ipcMain.handle('video:discard', async (event, cachePath) => {
  if (!isTrustedSender(event) || typeof cachePath !== 'string') return false;
  await fs.promises.unlink(cachePath).catch(() => {});
  return true;
});

ipcMain.on('video:open-editor', (event, cachePath) => {
  if (!isTrustedSender(event) || typeof cachePath !== 'string') return;
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 820,
    minHeight: 580,
    title: 'Klipex - Editor de Video Lite',
    icon: getAppIconPath(),
    webPreferences: createWebPreferences()
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'video-editor.html'), { query: { file: cachePath } });
});

function getQueueCacheDir() {
  return path.join(app.getPath('userData'), 'queue-cache');
}

function loadCaptureQueueFromDisk() {
  try {
    const dir = getQueueCacheDir();
    const indexPath = path.join(dir, 'queue.json');
    if (!fs.existsSync(indexPath)) return;
    const raw = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
    if (!Array.isArray(raw)) return;
    captureQueue = raw
      .map((entry) => {
        const imgPath = path.join(dir, entry.fileName || '');
        if (!fs.existsSync(imgPath)) return null;
        const b64 = fs.readFileSync(imgPath).toString('base64');
        return {
          id: entry.id,
          createdAt: entry.createdAt || Date.now(),
          dataUrl: `data:image/png;base64,${b64}`
        };
      })
      .filter(Boolean);
  } catch {
    // ignore corrupted queue cache
  }
}

async function saveCaptureQueueToDisk() {
  try {
    const dir = getQueueCacheDir();
    await fs.promises.mkdir(dir, { recursive: true });
    const index = [];
    for (const item of captureQueue) {
      const fileName = `${item.id}.png`;
      const imgPath = path.join(dir, fileName);
      if (!fs.existsSync(imgPath) && typeof item.dataUrl === 'string') {
        const b64 = item.dataUrl.replace(/^data:image\/\w+;base64,/, '');
        await fs.promises.writeFile(imgPath, Buffer.from(b64, 'base64'));
      }
      index.push({ id: item.id, fileName, createdAt: item.createdAt });
    }
    await fs.promises.writeFile(path.join(dir, 'queue.json'), JSON.stringify(index, null, 2), 'utf8');
  } catch {
    // ignore queue write errors
  }
}

ipcMain.handle('ocr:extract', async (event, dataUrl) => {
  if (!isTrustedSender(event) || !isValidPngDataUrl(dataUrl)) {
    return { ok: false, error: 'Imagen inválida' };
  }
  if (process.platform !== 'win32') {
    return { ok: false, error: 'OCR nativo disponible solo en Windows 10/11 por ahora.' };
  }
  const os = require('os');
  const { execFile } = require('child_process');
  const tmpPng = path.join(os.tmpdir(), `klipex-ocr-${Date.now()}.png`);
  try {
    const b64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
    await fs.promises.writeFile(tmpPng, Buffer.from(b64, 'base64'));
    const psScript = [
      'param([string]$ImgPath)',
      'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
      '$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]',
      '$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]',
      '$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime]',
      'function Await($WinRtTask, $ResultType) {',
      "  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0].MakeGenericMethod($ResultType)",
      '  $netTask = $asTask.Invoke($null, @($WinRtTask))',
      '  $netTask.Wait(-1) | Out-Null',
      '  return $netTask.Result',
      '}',
      '$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ImgPath)) ([Windows.Storage.StorageFile])',
      '$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])',
      '$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])',
      '$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])',
      '$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()',
      "if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language('en-US'))) }",
      "if (-not $engine) { throw 'No hay motor OCR disponible en Windows.' }",
      '$res = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])',
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
      'Write-Output ($res.Lines | ForEach-Object { $_.Text })'
    ].join('\r\n');
    const tmpPs1 = path.join(os.tmpdir(), `klipex-ocr-${Date.now()}.ps1`);
    await fs.promises.writeFile(tmpPs1, '\uFEFF' + psScript, 'utf8');
    const text = await new Promise((resolve, reject) => {
      execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', tmpPs1, tmpPng], { timeout: 15000 }, (err, stdout, stderr) => {
        fs.promises.unlink(tmpPs1).catch(() => {});
        if (err) reject(new Error(stderr || err.message));
        else resolve((stdout || '').trim());
      });
    });
    if (text) clipboard.writeText(text);
    return { ok: true, text };
  } catch (err) {
    return { ok: false, error: err.message || 'Error en OCR' };
  } finally {
    fs.promises.unlink(tmpPng).catch(() => {});
  }
});
