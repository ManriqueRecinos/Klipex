/*
 * Puente entre las vistas y Rust: expone window.electronAPI (nombre histórico) sobre el IPC de Tauri.
 * Se inyecta como initialization_script en cada ventana, antes que las vistas.
 * Las vistas de src solo usan esta interfaz.
 *
 *  - send(canal, ...args)   → comando Rust `ipc_send`   (sin respuesta)
 *  - invoke(canal, ...args) → comando Rust `ipc_invoke` (Promise)
 *  - listen(canal, cb)      → eventos dirigidos a esta ventana + cola de
 *                             mensajes pendientes (`__pull`) para no perder
 *                             lo que Rust envió antes de que la vista cargase.
 */
(function () {
  'use strict';
  if (window.electronAPI) return;

  const internals = () => window.__TAURI_INTERNALS__;
  const call = (cmd, args, options) => internals().invoke(cmd, args, options);

  const send = (channel) => (...args) => {
    call('ipc_send', { channel, args }).catch((err) => console.warn('[klipex]', channel, err));
  };
  const invoke = (channel) => (...args) => call('ipc_invoke', { channel, args });

  /** canal → Promise con los mensajes pendientes que Rust guardó para esta ventana. */
  const pulled = new Map();

  const listen = (channel) => (callback) => {
    if (typeof callback !== 'function') return () => {};
    let unlisten = null;
    let disposed = false;
    const deliver = (payload) => {
      const args = Array.isArray(payload) ? payload : [payload];
      try { callback(...args); } catch (err) { console.error(err); }
    };
    const label = internals().metadata.currentWindow.label;
    const handlerId = internals().transformCallback((event) => deliver(event.payload));
    call('plugin:event|listen', { event: channel, target: { kind: 'WebviewWindow', label }, handler: handlerId })
      .then((id) => {
        unlisten = id;
        if (disposed) call('plugin:event|unlisten', { event: channel, eventId: id });
        // Lo que Rust dejó pendiente para esta ventana antes de que escucháramos. Se pide una
        // sola vez por canal y se reparte a TODOS los oyentes de ese canal (p. ej. el editor
        // tiene dos para 'screenshot-captured'); antes solo lo recibía el primero en registrarse.
        if (!pulled.has(channel)) pulled.set(channel, call('ipc_invoke', { channel: '__pull', args: [channel] }));
        return pulled.get(channel);
      })
      .then((pending) => (pending || []).forEach(deliver))
      .catch((err) => console.warn('[klipex] listen', channel, err));
    return () => {
      disposed = true;
      if (unlisten !== null) call('plugin:event|unlisten', { event: channel, eventId: unlisten });
    };
  };

  // window.close() de las vistas (Ajustes, vista previa, recorte…): que cierre la ventana nativa.
  window.close = () => send('window:close')();

  const isImageDataUrl = (value) =>
    typeof value === 'string' && (value.startsWith('data:image/png;base64,') || value.startsWith('data:image/jpeg;base64,'));

  // -webkit-app-region no funciona en WebView2 con Tauri: se emula con startDragging.
  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.detail > 1) return;
    for (let el = e.target; el && el.nodeType === 1; el = el.parentElement) {
      if (el.matches('button, input, select, textarea, a, [contenteditable]')) return;
      const region = getComputedStyle(el).getPropertyValue('-webkit-app-region') || getComputedStyle(el).getPropertyValue('app-region');
      if (region && region.trim() === 'no-drag') return;
      if ((region && region.trim() === 'drag') || el.hasAttribute('data-tauri-drag-region') || el.classList.contains('drag-handle')) {
        e.preventDefault();
        call('plugin:window|start_dragging', { label: internals().metadata.currentWindow.label });
        return;
      }
    }
  }, true);

  window.electronAPI = Object.freeze({
    platform: '__KLIPEX_PLATFORM__',
    version: '__KLIPEX_VERSION__',

    triggerCapture: send('trigger-capture'),
    triggerFullScreen: send('trigger-fullscreen'),
    checkForUpdates: send('check-updates'),
    minimizeToolbar: send('minimize-toolbar'),
    resizeToolbar: (width, height) => send('toolbar:resize')(Number(width), Number(height)),
    quitApp: send('quit-app'),

    closeEditor: send('close-editor'),
    windowMinimize: send('editor-minimize'),
    windowMaximize: send('editor-maximize'),
    openEditor: send('editor:open'),
    openApp: send('app:open'),
    copyImage: invoke('copy-image'),
    saveImage: invoke('save-image'),
    copyText: invoke('clipboard:write-text'),
    extractTextOcr: invoke('ocr:extract'),
    onScreenshotCaptured: listen('screenshot-captured'),

    onCropInit: (callback) => listen('crop-init')((dataUrl) => {
      if (isImageDataUrl(dataUrl)) callback(dataUrl);
    }),
    notifyCropReady: send('crop-ready'),
    completeCrop: send('crop-complete'),
    cancelCrop: send('crop-cancel'),

    addToQueue: send('queue-add'),
    removeFromQueue: send('queue-remove'),
    clearQueue: send('queue-clear'),
    onQueueUpdated: listen('queue-updated'),
    listQueue: invoke('queue:list'),
    openQueue: send('queue:open'),
    editQueueItem: invoke('queue:edit'),
    removeQueueItem: invoke('queue:remove'),

    onPickerInit: listen('picker-init'),
    selectDisplay: send('picker-select'),
    cancelPicker: send('picker-cancel'),

    getSettings: invoke('settings:get'),
    updateSettings: invoke('settings:update'),
    getDefaultSettings: invoke('settings:defaults'),
    submitBugReport: invoke('bug:submit'),
    openSettings: (tab, singleMode = false) => send('settings:open')(tab || null, Boolean(singleMode)),
    pauseGlobalShortcuts: (paused) => send('settings:pause-shortcuts')(Boolean(paused)),
    onSettingsUpdated: listen('settings:updated'),

    // Video: grabación nativa en Rust (src-tauri/src/video.rs); las vistas no cambian.
    startVideoScreen: send('video:start-screen'),
    startVideoRegion: send('video:start-region'),
    beginPendingVideo: send('video:begin-now'),
    pauseVideo: send('video:pause'),
    selectVideoRegion: send('video:region-selected'),
    cancelVideoRegion: send('video:region-cancel'),
    stopVideo: send('video:stop'),
    saveVideoRecording: invoke('video:save'),
    saveVideoFinal: (videoId, ext) => invoke('video:save-final')(videoId, ext === 'mp4' ? 'mp4' : 'webm'),
    discardVideoCache: invoke('video:discard'),
    // Cuerpo binario (sin JSON): el video exportado puede pesar cientos de MB.
    exportVideo: (buffer, ext) => call('video_export', buffer instanceof ArrayBuffer ? buffer : new Uint8Array(buffer).buffer, {
      headers: { 'x-klipex-ext': ext === 'mp4' ? 'mp4' : 'webm' }
    }),
    openVideoEditor: send('video:open-editor'),
    // WebView2 sirve los protocolos propios como http://<esquema>.localhost.
    videoUrl: (videoId) => ('__KLIPEX_PLATFORM__' === 'win32' ? 'http://klipex-media.localhost' : 'klipex-media://localhost') + `/video/${encodeURIComponent(String(videoId || ''))}`,
    onVideoStatus: listen('video:status'),
    onToolbarGhost: listen('toolbar-ghost'),
    onRecorderStart: listen('recorder:start'),
    onRecorderPause: listen('recorder:pause'),
    onRecorderStop: listen('recorder:stop'),

    updateReady: send('update:ready'),
    updateAction: (action) => send('update:action')(String(action)),
    onUpdateInit: listen('update:init'),
    onUpdateState: listen('update:state')
  });
})();
