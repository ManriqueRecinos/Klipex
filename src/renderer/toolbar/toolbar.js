'use strict';

/* Barra flotante: acciones rápidas con el atajo configurado en cada tooltip. */
const api = window.electronAPI;
const I18n = window.KlipexI18n;
const SC = window.KlipexShortcuts;
const $ = (id) => document.getElementById(id);

let settings = null;
let recording = false;

const ACTIONS = {
  region: { btn: 'btn-capture', label: 'toolbar.capture_region', field: 'captureShortcut', run: () => api.triggerCapture() },
  fullscreen: { btn: 'btn-fullscreen', label: 'toolbar.capture_fullscreen', field: 'fullScreenShortcut', run: () => api.triggerFullScreen() },
  'video-screen': { btn: 'btn-record', label: 'toolbar.record_screen', field: 'videoScreenShortcut', run: () => api.startVideoScreen() },
  'video-region': { btn: 'btn-record-region', label: 'toolbar.record_region', field: 'videoRegionShortcut', run: () => api.startVideoRegion() }
};

function refreshTitles() {
  Object.values(ACTIONS).forEach((a) => {
    const el = $(a.btn);
    const isVideo = a.field.startsWith('video');
    const label = recording && isVideo ? I18n.t('toolbar.stop_recording') : I18n.t(a.label);
    const accel = settings ? SC.format(settings[a.field], api.platform) : '';
    el.title = accel ? `${label} (${accel})` : label;
    el.setAttribute('aria-label', el.title);
  });
}

Object.values(ACTIONS).forEach((a) => {
  $(a.btn).addEventListener('click', () => {
    if (recording && a.field.startsWith('video')) api.stopVideo();
    else a.run();
  });
});

$('btn-editor').addEventListener('click', () => api.openEditor());
$('btn-queue').addEventListener('click', () => api.openQueue());
$('btn-settings').addEventListener('click', () => api.openSettings());
$('btn-minimize').addEventListener('click', () => api.minimizeToolbar());
$('btn-quit').addEventListener('click', () => api.quitApp());

function updateBadge(items) {
  const count = Array.isArray(items) ? items.length : 0;
  const badge = $('queue-badge');
  badge.textContent = count > 9 ? '9+' : String(count);
  badge.hidden = count === 0;
}

api.onVideoStatus((st) => {
  recording = Boolean(st && st.recording);
  ['btn-record', 'btn-record-region'].forEach((id) => $(id).classList.toggle('recording', recording));
  refreshTitles();
});
api.onQueueUpdated(updateBadge);
api.onSettingsUpdated((s) => { settings = s; refreshTitles(); });
api.getSettings().then((s) => { settings = s; refreshTitles(); });
api.listQueue().then(updateBadge);
I18n.onChange(refreshTitles);
