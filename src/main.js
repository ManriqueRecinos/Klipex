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
  shell
} = require('electron');
const path = require('path');
const fs = require('fs');

const isMac = process.platform === 'darwin';

let toolbarWindow = null;
let editorWindow = null;
let cropWindow = null;
let pickerWindow = null;
let tray = null;

function createWebPreferences() {
  return {
    preload: path.join(__dirname, 'preload.js'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    additionalArguments: [`--app-version=${app.getVersion()}`]
  };
}

function createToolbarWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  const toolbarWidth = 68;
  const toolbarHeight = 230;

  toolbarWindow = new BrowserWindow({
    width: toolbarWidth,
    height: toolbarHeight,
    x: width - toolbarWidth - 16,
    y: Math.round((height - toolbarHeight) / 2),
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
    webPreferences: createWebPreferences()
  });

  if (isMac) {
    toolbarWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    toolbarWindow.setAlwaysOnTop(true, 'floating');
  }

  toolbarWindow.loadFile(path.join(__dirname, 'toolbar.html'));

  toolbarWindow.on('closed', () => {
    toolbarWindow = null;
  });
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
        { role: 'about', label: 'Acerca de ScreenShot' },
        { type: 'separator' },
        { role: 'hide', label: 'Ocultar ScreenShot' },
        { role: 'hideOthers', label: 'Ocultar otros' },
        { role: 'unhide', label: 'Mostrar todo' },
        { type: 'separator' },
        { role: 'quit', label: 'Salir de ScreenShot' }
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

function createTray() {
  const iconSvg = isMac
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="none" stroke="#000000" stroke-width="1.8"/><circle cx="8" cy="8" r="2.8" fill="#000000"/></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="#3499cb"/><circle cx="8" cy="8" r="3" fill="#ffffff"/></svg>`;
  const icon = nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString('base64')}`
  );
  if (isMac) {
    icon.setTemplateImage(true);
  }
  tray = new Tray(icon);
  tray.setToolTip(isMac ? 'ScreenShot (⌥S / ⌘⇧S)' : 'ScreenShot (Alt+S / Ctrl+Shift+S)');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Mostrar barra flotante',
      click: () => {
        if (toolbarWindow && !toolbarWindow.isDestroyed()) {
          toolbarWindow.show();
        } else {
          createToolbarWindow();
        }
      }
    },
    { label: 'Capturar recorte (Alt+S)', click: () => startRegionCapture() },
    { label: 'Capturar pantalla (Ctrl+Shift+S)', click: () => startFullScreenCapture() },
    { type: 'separator' },
    { label: 'Salir', click: () => app.quit() }
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.isVisible() ? toolbarWindow.hide() : toolbarWindow.show();
    }
  });
}

async function captureScreen() {
  if (!(await ensureMacScreenPermission())) return;
  try {
    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.hide();
    }

    // Small delay so the toolbar is completely hidden before capture
    await new Promise((resolve) => setTimeout(resolve, 180));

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

    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }

    if (!sources || sources.length === 0) {
      console.error('No screen sources found');
      return;
    }

    const primarySource = sources[0];
    const dataUrl = primarySource.thumbnail.toDataURL();
    openEditorWindow(dataUrl);
  } catch (err) {
    console.error('Error capturing screen:', err);
    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }
  }
}

function openEditorWindow(dataUrl) {
  if (editorWindow && !editorWindow.isDestroyed()) {
    editorWindow.close();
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
    webPreferences: createWebPreferences()
  });

  editorWindow.maximize();
  editorWindow.loadFile(path.join(__dirname, 'editor.html'));

  editorWindow.webContents.once('did-finish-load', () => {
    editorWindow.webContents.send('screenshot-captured', dataUrl);
  });

  editorWindow.on('closed', () => {
    editorWindow = null;
  });
}

app.whenReady().then(() => {
  setupMacAppMenu();
  createToolbarWindow();
  createTray();

  globalShortcut.register('CommandOrControl+Shift+S', () => {
    startFullScreenCapture();
  });

  globalShortcut.register('Alt+S', () => {
    startRegionCapture();
  });

  globalShortcut.register('CommandOrControl+Shift+A', () => {
    startFullScreenCapture();
  });

  app.on('activate', () => {
    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.show();
    } else if (BrowserWindow.getAllWindows().length === 0) {
      createToolbarWindow();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC Handlers
ipcMain.on('trigger-capture', () => {
  startRegionCapture();
});

ipcMain.on('crop-complete', (_event, dataUrl) => {
  if (cropWindow && !cropWindow.isDestroyed()) {
    cropWindow.close();
  }
  openEditorWindow(dataUrl);
});

ipcMain.on('crop-cancel', () => {
  if (cropWindow && !cropWindow.isDestroyed()) {
    cropWindow.close();
  }
});

ipcMain.on('picker-select', async (_event, sourceId) => {
  if (pickerWindow && !pickerWindow.isDestroyed()) {
    pickerWindow.close();
  }
  await captureDisplayBySourceId(sourceId);
});

ipcMain.on('picker-cancel', () => {
  if (pickerWindow && !pickerWindow.isDestroyed()) {
    pickerWindow.close();
  }
});

async function startRegionCapture() {
  if (!(await ensureMacScreenPermission())) return;
  try {
    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.hide();
    }
    await new Promise((resolve) => setTimeout(resolve, 180));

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

    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }

    const match = sources.find((s) => String(s.display_id) === String(targetDisplay.id)) || sources[0];
    if (!match || match.thumbnail.isEmpty()) {
      console.error('Empty screen thumbnail in startRegionCapture');
      return;
    }

    const dataUrl = match.thumbnail.toDataURL();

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
    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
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

  try {
    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.hide();
    }
    await new Promise((resolve) => setTimeout(resolve, 150));

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 420, height: 260 }
    });

    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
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
    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }
  }
}

async function captureDisplayBySourceId(sourceId) {
  try {
    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.hide();
    }
    await new Promise((resolve) => setTimeout(resolve, 180));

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

    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }

    const target = sources.find((s) => s.id === sourceId) || sources[0];
    if (!target) return;
    openEditorWindow(target.thumbnail.toDataURL());
  } catch (err) {
    console.error('Error capturing selected display:', err);
    if (toolbarWindow && !toolbarWindow.isDestroyed()) {
      toolbarWindow.showInactive();
    }
  }
}

ipcMain.on('quit-app', () => {
  app.quit();
});

ipcMain.on('minimize-toolbar', () => {
  if (toolbarWindow && !toolbarWindow.isDestroyed()) {
    toolbarWindow.hide();
  }
});

ipcMain.on('close-editor', () => {
  if (editorWindow && !editorWindow.isDestroyed()) {
    editorWindow.close();
  }
});

ipcMain.on('editor-minimize', () => {
  if (editorWindow && !editorWindow.isDestroyed()) {
    editorWindow.minimize();
  }
});

ipcMain.on('editor-maximize', () => {
  if (editorWindow && !editorWindow.isDestroyed()) {
    editorWindow.isMaximized() ? editorWindow.unmaximize() : editorWindow.maximize();
  }
});

ipcMain.handle('copy-image', async (_event, dataUrl) => {
  try {
    const img = nativeImage.createFromDataURL(dataUrl);
    clipboard.writeImage(img);
    return { ok: true };
  } catch (err) {
    console.error('Failed to copy image:', err);
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('save-image', async (_event, dataUrl) => {
  try {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const defaultName = `ScreenShot-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;

    const { canceled, filePath } = await dialog.showSaveDialog(editorWindow, {
      title: 'Guardar captura de pantalla',
      defaultPath: path.join(app.getPath('pictures'), defaultName),
      filters: [{ name: 'PNG Image', extensions: ['png'] }]
    });

    if (canceled || !filePath) {
      return { ok: false, canceled: true };
    }

    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
    fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
    return { ok: true, filePath };
  } catch (err) {
    console.error('Failed to save image:', err);
    return { ok: false, error: err.message };
  }
});
