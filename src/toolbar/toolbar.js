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

// ---------------------------------------------------------------- contraer / abrir
// Estados: abierta y fija, contraída en un botón, o abierta "de paso" al pasar el mouse
// (se vuelve a contraer al salir). Un clic en el botón la deja abierta.
const COLLAPSE_KEY = 'klipex.toolbar.collapsed';
const PILL = { w: 34, h: 46 };
let collapsed = localStorage.getItem(COLLAPSE_KEY) === '1';
let peeking = false;
let leaveTimer = null;

let lastSize = '';

/** Pide a Rust el tamaño exacto de lo que se ve (barra o botón), solo si cambió. */
function fitWindow() {
  const open = !collapsed || peeking;
  const [w, h] = open ? [46, Math.ceil(document.querySelector('.dock').getBoundingClientRect().height) + 6] : [PILL.w, PILL.h];
  if (open && h <= 6) return; // la barra aún no se ha pintado
  if (`${w}x${h}` === lastSize) return;
  lastSize = `${w}x${h}`;
  api.resizeToolbar(w, h);
}

function render() {
  const open = !collapsed || peeking;
  document.body.classList.toggle('collapsed', !open);
  $('pill').hidden = open;
  fitWindow();
}

function setCollapsed(value) {
  collapsed = value;
  peeking = false;
  localStorage.setItem(COLLAPSE_KEY, value ? '1' : '0');
  render();
}

$('btn-collapse').addEventListener('click', () => setCollapsed(true));
$('pill').addEventListener('mouseenter', () => { peeking = true; render(); });
$('pill').addEventListener('click', () => setCollapsed(false));
// Clic en la barra abierta "de paso": queda fija.
document.querySelector('.dock').addEventListener('mousedown', () => { if (peeking) setCollapsed(false); });
document.addEventListener('mouseleave', () => {
  if (!peeking) return;
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(() => { peeking = false; render(); }, 450);
});
document.addEventListener('mouseenter', () => clearTimeout(leaveTimer));
new ResizeObserver(fitWindow).observe(document.querySelector('.dock'));
render();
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
