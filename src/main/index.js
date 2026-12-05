'use strict';

/**
 * Punto de entrada del proceso principal (composition root).
 * Aquí, y solo aquí, se instancian modelos, servicios, vistas y controladores
 * y se inyectan sus dependencias. Ningún módulo importa `electron` por su cuenta
 * salvo para tipos: todo llega por constructor, lo que permite probarlos aislados.
 */
const path = require('path');
const electron = require('electron');

const {
  app, BrowserWindow, ipcMain, desktopCapturer, screen, globalShortcut, clipboard,
  nativeImage, dialog, Tray, Menu, systemPreferences, shell, session, protocol, net
} = electron;

const { REPOSITORY, UPDATE } = require('./config/constants');
const { createAppPaths } = require('./config/paths');
const { SettingsStore } = require('./models/SettingsStore');
const { CaptureQueue } = require('./models/CaptureQueue');
const { QueueRepository } = require('./models/QueueRepository');
const { ScreenCaptureService } = require('./services/ScreenCaptureService');
const { ImageExportService } = require('./services/ImageExportService');
const { VideoFileService } = require('./services/VideoFileService');
const { OcrService } = require('./services/OcrService');
const { ShortcutService } = require('./services/ShortcutService');
const { UrlPolicy } = require('./services/update/UrlPolicy');
const { HttpsClient } = require('./services/update/HttpsClient');
const { ManifestVerifier } = require('./services/update/ManifestVerifier');
const { WindowsInstaller } = require('./services/update/WindowsInstaller');
const { UpdateService } = require('./services/update/UpdateService');
const UPDATE_PUBLIC_KEY = require('./services/update/publicKey');
const { WindowManager } = require('./views/WindowManager');
const { TrayView } = require('./views/TrayView');
const { installMacAppMenu } = require('./views/AppMenuView');
const { IpcRouter } = require('./ipc/IpcRouter');
const { hardenApp } = require('./security/hardening');
const { registerMediaScheme, handleMediaProtocol } = require('./security/mediaProtocol');
const { ToolbarController } = require('./controllers/ToolbarController');
const { EditorController } = require('./controllers/EditorController');
const { QueueController } = require('./controllers/QueueController');
const { SettingsController } = require('./controllers/SettingsController');
const { CaptureController } = require('./controllers/CaptureController');
const { VideoController } = require('./controllers/VideoController');
const { OcrController } = require('./controllers/OcrController');
const { UpdateController } = require('./controllers/UpdateController');
const { AppController } = require('./controllers/AppController');
const { BugReportController } = require('./controllers/BugReportController');
const { BugReportService } = require('./services/BugReportService');
const { createTranslator } = require('./i18n');

// Todas las vistas en sandbox (también las que se creen en el futuro).
app.enableSandbox();
registerMediaScheme(protocol);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  bootstrap();
}

function bootstrap() {
  const paths = createAppPaths({ srcDir: path.resolve(__dirname, '..'), userDataDir: app.getPath('userData') });

  // Modelos
  const settings = new SettingsStore({ filePath: paths.settingsFile });
  const t = createTranslator(() => settings.get().language);
  const queue = new CaptureQueue({ repository: new QueueRepository({ dir: paths.queueDir }) });

  // Servicios
  const capture = new ScreenCaptureService({ desktopCapturer, screen, systemPreferences, dialog, shell, t });
  const reports = new BugReportService({ shell, reportsDir: path.join(app.getPath('documents'), 'Klipex', 'Reportes'), appVersion: app.getVersion() });
  const images = new ImageExportService({ clipboard, nativeImage, dialog, picturesDir: app.getPath('pictures'), t });
  const videoFiles = new VideoFileService({ cacheDir: paths.videoCacheDir, videosDir: path.join(app.getPath('videos'), 'Klipex'), dialog, shell });
  const ocr = new OcrService();
  const shortcuts = new ShortcutService({ globalShortcut });
  const policy = new UrlPolicy(REPOSITORY);
  const updates = new UpdateService({
    http: new HttpsClient({ policy, userAgent: `Klipex/${app.getVersion()}` }),
    policy,
    verifier: new ManifestVerifier({ publicKeyPem: UPDATE_PUBLIC_KEY, installerName: UPDATE.installerAssetName }),
    installer: new WindowsInstaller({ isPackaged: app.isPackaged }),
    settings,
    currentVersion: app.getVersion(),
    updatesDir: paths.updatesDir
  });

  // Vistas
  const windows = new WindowManager({ BrowserWindow, paths, appVersion: app.getVersion(), devTools: !app.isPackaged });
  const tray = new TrayView({ Tray, Menu, nativeImage, iconPath: paths.appIcon });
  const router = new IpcRouter({ ipcMain, rendererDir: paths.rendererDir, windows });

  // Controladores
  const toolbar = new ToolbarController({ windows, screen, settings });
  const editor = new EditorController({ windows, queue, images });
  const queueController = new QueueController({ windows, queue, editor });
  const captureController = new CaptureController({ windows, capture, toolbar, editor });
  const video = new VideoController({ windows, screen, capture, captureController, shortcuts, settings, files: videoFiles, dialog, t });
  const actions = {
    showToolbar: () => toolbar.show(),
    captureRegion: () => captureController.captureRegion(),
    captureFullScreen: () => captureController.captureFullScreen(),
    startVideo: (mode) => video.start(mode),
    openQueue: () => queueController.openWindow(),
    openSettings: () => settingsController.openWindow('general'),
    openReport: () => settingsController.openWindow('report'),
    checkUpdates: () => updateController.check({ manual: true }),
    quit: () => app.quit()
  };
  const settingsController = new SettingsController({ windows, settings, shortcuts, actions });
  const updateController = new UpdateController({ windows, updates, settings, shell, app });
  const appController = new AppController({ app, windows, toolbar, tray, settings, updateController, actions, t });

  [toolbar, editor, queueController, settingsController, captureController, video, new OcrController({ ocr }), new BugReportController({ reports }), updateController]
    .forEach((controller) => controller.register(router, actions));

  app.on('second-instance', () => appController.onSecondInstance());
  app.on('window-all-closed', () => {
    // Klipex sigue vivo en la bandeja hasta que el usuario elige Salir.
  });
  app.on('before-quit', () => tray.destroy());
  app.on('will-quit', () => shortcuts.dispose());

  app.whenReady().then(async () => {
    hardenApp({ app, session, windows, paths });
    handleMediaProtocol({ protocol, net, files: videoFiles });
    if (process.platform === 'darwin') installMacAppMenu({ Menu, appName: app.name, actions });
    settings.load();
    queue.load();
    const failed = settingsController.applyShortcuts();
    if (failed.length) console.warn('[shortcuts] No se pudieron registrar:', failed.join(', '));
    await appController.start({ hidden: process.argv.includes('--hidden') });
    // Borra instaladores sobrantes de una actualización anterior.
    setTimeout(() => updates.cleanup(), 30000);
  });
}
