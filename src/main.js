const {
  app,
  BrowserWindow,
  ipcMain,
  desktopCapturer,
  screen,
  globalShortcut,
  clipboard,
  nativeImage,
  dialog
} = require('electron');
const path = require('path');
const fs = require('fs');

let toolbarWindow = null;
let editorWindow = null;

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
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  toolbarWindow.loadFile(path.join(__dirname, 'toolbar.html'));

  toolbarWindow.on('closed', () => {
    toolbarWindow = null;
  });
}

async function captureScreen() {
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
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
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
  createToolbarWindow();

  globalShortcut.register('CommandOrControl+Shift+S', () => {
    captureScreen();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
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
  captureScreen();
});

ipcMain.on('quit-app', () => {
  app.quit();
});

ipcMain.on('minimize-toolbar', () => {
  if (toolbarWindow && !toolbarWindow.isDestroyed()) {
    toolbarWindow.minimize();
  }
});

ipcMain.on('close-editor', () => {
  if (editorWindow && !editorWindow.isDestroyed()) {
    editorWindow.close();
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
