'use strict';

const { pathToFileURL } = require('url');
const { MEDIA_SCHEME } = require('../ipc/channels');

/** Debe llamarse antes de app.ready. */
function registerMediaScheme(protocol) {
  protocol.registerSchemesAsPrivileged([
    { scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } }
  ]);
}

/**
 * klipex-media://video/<id> sirve grabaciones de la caché. El id se valida y se
 * resuelve con VideoFileService.resolve (confinado a video-cache).
 */
function handleMediaProtocol({ protocol, net, files }) {
  protocol.handle(MEDIA_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== 'video') return new Response('Not found', { status: 404 });
      const filePath = files.resolve(decodeURIComponent(url.pathname.replace(/^\//, '')));
      const res = await net.fetch(pathToFileURL(filePath).toString(), { headers: request.headers, bypassCustomProtocolHandlers: true });
      const headers = new Headers(res.headers);
      headers.set('Access-Control-Allow-Origin', '*');
      headers.set('Content-Type', 'video/webm');
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    } catch (_err) {
      return new Response('Not found', { status: 404 });
    }
  });
}

module.exports = { registerMediaScheme, handleMediaProtocol };
