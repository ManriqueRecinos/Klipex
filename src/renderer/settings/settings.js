'use strict';

const shortcutInput = document.getElementById('shortcut-input');
const fullScreenShortcutInput = document.getElementById('fullscreen-shortcut-input');
const queueShortcutInput = document.getElementById('queue-shortcut-input');
const videoScreenInput = document.getElementById('video-screen-shortcut');
const videoRegionInput = document.getElementById('video-region-shortcut');
const langSelect = document.getElementById('lang-select');
const fontSelect = document.getElementById('font-select');
const optDimensions = document.getElementById('opt-dimensions');
const optCrosshair = document.getElementById('opt-crosshair');
const optHideToolbar = document.getElementById('opt-hide-toolbar');
const statusEl = document.getElementById('status');

let currentDict = window.applyKlipexI18n('es');

function mapCodeToKey(e) {
  const code = e.code || '';
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad') && code.length === 7) return code.slice(6);
  if (/^F\d{1,2}$/.test(code)) return code;
  const special = {
    Space: 'Space',
    Enter: 'Return',
    Escape: 'Escape',
    Tab: 'Tab',
    Backspace: 'Backspace',
    Delete: 'Delete',
    Insert: 'Insert',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    PrintScreen: 'PrintScreen'
  };
  if (special[code]) return special[code];
  if (e.key && e.key.length === 1 && !/\s/.test(e.key)) return e.key.toUpperCase();
  return null;
}

function bindShortcutRecorder(input, fallback) {
  input.addEventListener('focus', () => {
    if (window.electronAPI && window.electronAPI.pauseGlobalShortcuts) {
      window.electronAPI.pauseGlobalShortcuts(true);
    }
    input.dataset.prev = input.value;
    input.value = currentDict.settings_shortcut_recording || 'Presiona teclas...';
  });

  input.addEventListener('blur', () => {
    if (window.electronAPI && window.electronAPI.pauseGlobalShortcuts) {
      window.electronAPI.pauseGlobalShortcuts(false);
    }
    if (input.value === (currentDict.settings_shortcut_recording || 'Presiona teclas...') || input.value.endsWith('+')) {
      input.value = input.dataset.prev || fallback;
    }
  });

  input.addEventListener('keydown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const mods = [];
    if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');

    const isModifierOnly = ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(e.key);
    if (isModifierOnly) {
      input.value = mods.length ? `${mods.join('+')}+` : (currentDict.settings_shortcut_recording || 'Presiona teclas...');
      return;
    }

    const key = mapCodeToKey(e);
    if (key) {
      const accel = mods.length ? `${mods.join('+')}+${key}` : key;
      input.value = accel;
      input.dataset.prev = accel;
      input.blur();
    }
  });
  input.addEventListener('mousedown', (e) => {
    if (document.activeElement !== input) return;
    e.preventDefault();
    e.stopPropagation();
    const mods = [];
    if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    const btnMap = { 0: 'LeftClick', 1: 'MiddleClick', 2: 'RightClick' };
    const btnName = btnMap[e.button];
    if (!btnName) return;
    const accel = mods.length ? `${mods.join('+')}+${btnName}` : btnName;
    input.value = accel;
    input.dataset.prev = accel;
    input.blur();
  });

  input.addEventListener('contextmenu', (e) => {
    if (document.activeElement === input) e.preventDefault();
  });
}

bindShortcutRecorder(shortcutInput, 'Alt+S');
bindShortcutRecorder(fullScreenShortcutInput, 'CommandOrControl+Shift+S');
bindShortcutRecorder(queueShortcutInput, 'Alt+LeftClick');
bindShortcutRecorder(videoScreenInput, 'CommandOrControl+Shift+V');
bindShortcutRecorder(videoRegionInput, 'Alt+V');
const toolIds = ['select', 'arrow', 'line', 'rect', 'pen', 'highlight', 'text', 'step', 'blur'];
const toolDefaults = { select: 'V', arrow: '1', line: 'L', rect: '2', pen: '3', highlight: 'H', text: '4', step: '5', blur: '6' };
toolIds.forEach((id) => bindShortcutRecorder(document.getElementById(`tool-${id}`), toolDefaults[id]));

const defaultColors = [
  { name: 'Info', hex: '#3b82f6' },
  { name: 'Secundario', hex: '#93c5fd' },
  { name: 'Crítico', hex: '#ef4444' },
  { name: 'Alerta', hex: '#eab308' },
  { name: 'Oscuro', hex: '#1e293b' }
];
const colorsListEl = document.getElementById('colors-list');
function renderColorRows(colors) {
  colorsListEl.innerHTML = '';
  (colors || defaultColors).forEach((c, idx) => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; align-items:center; gap:8px;';
    row.innerHTML = `
      <input type="color" class="cc-hex" value="${c.hex || '#3b82f6'}" style="width:36px; height:30px; border:none; background:transparent; cursor:pointer;" />
      <input type="text" class="cc-name" value="${c.name || ''}" placeholder="Nombre (ej. Crítico)" style="flex:1;" />
    `;
    colorsListEl.appendChild(row);
  });
}

langSelect.addEventListener('change', () => {
  currentDict = window.applyKlipexI18n(langSelect.value);
});
fontSelect.addEventListener('change', () => {
  document.body.style.fontFamily = fontSelect.value;
});

async function load() {
  const s = await window.electronAPI.getSettings();
  shortcutInput.value = s.captureShortcut || 'Alt+S';
  fullScreenShortcutInput.value = s.fullScreenShortcut || 'CommandOrControl+Shift+S';
  queueShortcutInput.value = s.queueShortcut || 'Alt+LeftClick';
  videoScreenInput.value = s.videoScreenShortcut || 'CommandOrControl+Shift+V';
  videoRegionInput.value = s.videoRegionShortcut || 'Alt+V';
  document.getElementById('vid-resolution').value = s.videoSettings?.resolution || '1080p';
  document.getElementById('vid-fps').value = String(s.videoSettings?.fps || 30);
  document.getElementById('vid-bitrate').value = s.videoSettings?.bitrate || 'medium';
  document.getElementById('vid-audio').value = s.videoSettings?.audio || 'none';
  toolIds.forEach((id) => {
    document.getElementById(`tool-${id}`).value = (s.toolShortcuts && s.toolShortcuts[id]) || toolDefaults[id];
  });
  renderColorRows(s.customColors || defaultColors);
  langSelect.value = s.language || 'es';
  if (fontSelect) {
    fontSelect.value = s.fontFamily || 'Arial, Helvetica, sans-serif';
    document.documentElement.style.setProperty('--font-sans', fontSelect.value);
  }
  optDimensions.checked = s.captureOptions?.showDimensions !== false;
  optCrosshair.checked = s.captureOptions?.showCrosshair !== false;
  optHideToolbar.checked = s.captureOptions?.hideToolbarOnCapture !== false;
  currentDict = window.applyKlipexI18n(langSelect.value);
}

document.getElementById('btn-save').addEventListener('click', async () => {
  statusEl.className = 'status';
  statusEl.textContent = '';
  const res = await window.electronAPI.updateSettings({
    captureShortcut: shortcutInput.value.trim(),
    fullScreenShortcut: fullScreenShortcutInput.value.trim(),
    queueShortcut: queueShortcutInput.value.trim(),
    fontFamily: fontSelect ? fontSelect.value : 'Arial, Helvetica, sans-serif',
    videoScreenShortcut: videoScreenInput.value.trim(),
    videoRegionShortcut: videoRegionInput.value.trim(),
    videoSettings: {
      resolution: document.getElementById('vid-resolution').value,
      fps: Number(document.getElementById('vid-fps').value),
      bitrate: document.getElementById('vid-bitrate').value,
      audio: document.getElementById('vid-audio').value
    },
    toolShortcuts: Object.fromEntries(toolIds.map((id) => [id, document.getElementById(`tool-${id}`).value.trim() || toolDefaults[id]])),
    customColors: Array.from(colorsListEl.children).map((row) => ({
      hex: row.querySelector('.cc-hex').value,
      name: row.querySelector('.cc-name').value.trim() || 'Color'
    })),
    language: langSelect.value,
    captureOptions: {
      showDimensions: optDimensions.checked,
      showCrosshair: optCrosshair.checked,
      hideToolbarOnCapture: optHideToolbar.checked
    }
  });
  if (res && res.ok) {
    statusEl.textContent = currentDict.settings_saved;
    setTimeout(() => window.close(), 450);
  } else {
    statusEl.className = 'status error';
    statusEl.textContent = res?.error || currentDict.settings_shortcut_error;
  }
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

const qs = new URLSearchParams(window.location.search);
const initialTab = qs.get('tab');
const isSingle = qs.get('single') === '1';
if (isSingle) {
  const tabsEl = document.querySelector('.tabs');
  if (tabsEl) tabsEl.style.display = 'none';
}
if (initialTab) {
  const targetBtn = document.querySelector(`.tab-btn[data-tab="${initialTab}"]`);
  if (targetBtn) targetBtn.click();
}

document.getElementById('btn-cancel').addEventListener('click', () => window.close());
load();
