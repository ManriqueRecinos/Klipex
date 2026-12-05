'use strict';

const { pathToFileURL } = require('url');
const { MEDIA_SCHEME } = require('../ipc/channels');

/**
 * Endurecimiento de sesión y webContents:
 *  - Sin navegación ni ventanas nuevas desde las vistas.
 *  - Permisos de medios solo para la ventana "recorder".
 *  - Peticiones solo a file:// dentro de src/renderer y assets, data:, blob: y klipex-media:
 *    (la caché de video solo desde el proceso principal).
 */
function hardenApp({ app, session, windows, paths }) {
  const allowedFilePrefixes = [paths.rendererDir, paths.assetsDir].map((dir) => pathToFileURL(dir).href.replace(/\/?$/, '/'));
  // La caché de video solo la lee el proceso principal (protocolo klipex-media), nunca una vista.
  const videoCachePrefix = pathToFileURL(paths.videoCacheDir).href.replace(/\/?$/, '/');
  const isRecorder = (wc) => Boolean(wc) && windows.nameOf(wc) === 'recorder';
  const mediaPermission = (permission) => permission === 'media' || permission === 'display-capture';

  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-navigate', (event) => event.preventDefault());
    contents.on('will-attach-webview', (event) => event.preventDefault());
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  });

  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, permission, callback) => callback(isRecorder(wc) && mediaPermission(permission)));
  ses.setPermissionCheckHandler((wc, permission) => isRecorder(wc) && mediaPermission(permission));
  ses.webRequest.onBeforeRequest((details, callback) => {
    const url = details.url;
    const allowed =
      url.startsWith('data:') ||
      url.startsWith('blob:') ||
      url.startsWith('devtools:') ||
      url.startsWith(`${MEDIA_SCHEME}:`) ||
      (url.startsWith('file:') && allowedFilePrefixes.some((prefix) => url.startsWith(prefix))) ||
      (url.startsWith(videoCachePrefix) && !details.webContentsId);
    callback({ cancel: !allowed });
  });
}

module.exports = { hardenApp };
