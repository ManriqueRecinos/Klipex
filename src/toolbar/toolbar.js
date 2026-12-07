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

$('btn-queue').addEventListener('click', () => api.openQueue());
$('btn-settings').addEventListener('click', () => api.openSettings());
$('btn-minimize').addEventListener('click', () => api.minimizeToolbar());

// ---------------------------------------------------------------- recoger / desplegar
// Estados: abierta y fija, recogida en una pestaña pegada al borde, o abierta "de paso" al
// pasar el mouse (se recoge al salir). Un clic en la pestaña o en la barra la deja fija.
//
// La ventana mide lo que se ve más 16 px de sombra (izquierda, arriba y abajo). Para que la
// animación no se corte: al desplegar, primero se agranda la ventana y luego se anima; al
// recoger, primero se anima y luego se encoge. Rust la mantiene centrada en vertical, así la
// pestaña no se mueve: la barra "nace" de ella.
const COLLAPSE_KEY = 'klipex.toolbar.collapsed';
const SHADOW = 16;
const OPEN_W = 48;
const TAB = { w: 18, h: 64 };
const COLLAPSE_MS = 260;
const dock = $('dock');
const items = $('items');

let collapsed = localStorage.getItem(COLLAPSE_KEY) === '1';
let peeking = false;
let leaveTimer = null;
let shrinkTimer = null;
let lastSize = '';

const isOpen = () => !collapsed || peeking;
const openHeight = () => Math.ceil(items.scrollHeight);

/** Pide a Rust el tamaño de ventana para el estado dado, solo si cambió. */
function requestSize(open) {
  const [w, h] = open ? [OPEN_W + SHADOW, openHeight() + SHADOW * 2] : [TAB.w + SHADOW, TAB.h + SHADOW * 2];
  if (open && h <= SHADOW * 2) return;
  if (`${w}x${h}` === lastSize) return;
  lastSize = `${w}x${h}`;
  api.resizeToolbar(w, h);
}

/** Retardo de cada elemento según su distancia al centro: se despliegan desde la pestaña. */
function staggerItems() {
  const children = [...items.children];
  const mid = (children.length - 1) / 2;
  children.forEach((el, i) => el.style.setProperty('--d', String(Math.round(Math.abs(i - mid)))));
}

function render({ animate = true } = {}) {
  clearTimeout(shrinkTimer);
  dock.style.setProperty('--open-h', `${openHeight()}px`);
  if (isOpen()) {
    requestSize(true);
    // Dos frames: la ventana ya tiene el tamaño nuevo antes de que empiece la animación.
    requestAnimationFrame(() => requestAnimationFrame(() => dock.classList.remove('collapsed')));
  } else {
    dock.classList.add('collapsed');
    if (animate) shrinkTimer = setTimeout(() => requestSize(false), COLLAPSE_MS);
    else requestSize(false);
  }
}

function setCollapsed(value) {
  collapsed = value;
  peeking = false;
  localStorage.setItem(COLLAPSE_KEY, value ? '1' : '0');
  render();
  updateCollapseButton();
}

// Botón de la barra: ">" recoge la barra fija; "<" (visible cuando se despliega por hover)
// la deja fija. Por eso el sentido cambia según el estado.
const COLLAPSE_ICON = { pin: '<path d="m15 18-6-6 6-6"/>', collapse: '<path d="m9 18 6-6-6-6"/>' };
function updateCollapseButton() {
  const btn = $('btn-collapse');
  const pinNow = collapsed && peeking;
  btn.querySelector('svg').innerHTML = pinNow ? COLLAPSE_ICON.pin : COLLAPSE_ICON.collapse;
  const title = I18n.t(pinNow ? 'toolbar.keep_open' : 'toolbar.collapse');
  btn.title = title;
  btn.setAttribute('aria-label', title);
}

$('btn-collapse').addEventListener('click', () => {
  if (collapsed && peeking) setCollapsed(false);
  else setCollapsed(true);
});
$('btn-editor').addEventListener('click', () => api.openEditor());

/** Opacidad de la barra (ajuste global, 30–100 %). Con el ratón encima se muestra al 100 %. */
let restingOpacity = 0.85;
function applyOpacity(s) {
  const value = s && Number.isFinite(s.toolbarOpacity) ? s.toolbarOpacity : 85;
  restingOpacity = Math.min(100, Math.max(30, value)) / 100;
  refreshOpacity();
}
let hovered = false;
let ghost = false;
function refreshOpacity() {
  dock.style.opacity = String(ghost ? 0 : hovered ? 1 : restingOpacity);
}
// Durante una captura la barra se vuelve invisible sin animación (la captura no debe salir con ella).
api.onToolbarGhost((on) => {
  ghost = Boolean(on);
  dock.style.transition = ghost ? 'none' : 'opacity 150ms ease';
  refreshOpacity();
});
dock.style.transition = 'opacity 150ms ease';
dock.addEventListener('mouseenter', () => { hovered = true; refreshOpacity(); });
dock.addEventListener('mouseleave', () => { hovered = false; refreshOpacity(); });
dock.addEventListener('mouseenter', () => {
  clearTimeout(leaveTimer);
  if (collapsed && !peeking) { peeking = true; render(); updateCollapseButton(); }
});
$('tab').addEventListener('click', () => setCollapsed(false));
// Clic en la barra abierta "de paso": queda fija.
// Ignora el botón de colapsar: su propio clic decide si la barra queda fija o se recoge.
items.addEventListener('mousedown', (e) => {
  if (e.target.closest('#btn-collapse')) return;
  if (peeking) setCollapsed(false);
});
document.addEventListener('mouseleave', () => {
  if (!peeking) return;
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(() => { peeking = false; render(); updateCollapseButton(); }, 450);
});
document.addEventListener('mouseenter', () => clearTimeout(leaveTimer));
new ResizeObserver(() => { dock.style.setProperty('--open-h', `${openHeight()}px`); if (isOpen()) requestSize(true); }).observe(items);
staggerItems();
if (!isOpen()) dock.classList.add('collapsed');
render({ animate: false });
updateCollapseButton();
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
api.onSettingsUpdated((s) => { settings = s; refreshTitles(); applyOpacity(s); });
api.getSettings().then((s) => { settings = s; refreshTitles(); applyOpacity(s); });
api.listQueue().then(updateBadge);
I18n.onChange(refreshTitles);
