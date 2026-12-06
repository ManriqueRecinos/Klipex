'use strict';

/* Vista de Configuraciones: formulario sobre los ajustes del proceso principal. */
const api = window.electronAPI;
const I18n = window.KlipexI18n;
const SC = window.KlipexShortcuts;
const t = (key, params) => I18n.t(key, params);
const $ = (id) => document.getElementById(id);

const TOOL_IDS = ['select', 'arrow', 'line', 'rect', 'pen', 'highlight', 'text', 'step', 'blur', 'vsnap', 'vsplit', 'vcut', 'vdetach'];
const MAX_COLORS = 12;
const MAX_ATTACHMENTS = 5;

const FONTS = [
  { group: 'bundled', name: 'Plus Jakarta Sans', value: "'Plus Jakarta Sans', Arial, sans-serif" },
  { group: 'sans', name: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { group: 'sans', name: 'Segoe UI', value: "'Segoe UI', system-ui, sans-serif" },
  { group: 'sans', name: 'Segoe UI Variable', value: "'Segoe UI Variable Text', 'Segoe UI', sans-serif" },
  { group: 'sans', name: 'Bahnschrift', value: 'Bahnschrift, Arial, sans-serif' },
  { group: 'sans', name: 'Calibri', value: 'Calibri, Arial, sans-serif' },
  { group: 'sans', name: 'Candara', value: 'Candara, Arial, sans-serif' },
  { group: 'sans', name: 'Corbel', value: 'Corbel, Arial, sans-serif' },
  { group: 'sans', name: 'Franklin Gothic', value: "'Franklin Gothic Medium', Arial, sans-serif" },
  { group: 'sans', name: 'Gill Sans', value: "'Gill Sans MT', 'Gill Sans', Arial, sans-serif" },
  { group: 'sans', name: 'Helvetica Neue', value: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { group: 'sans', name: 'Inter', value: 'Inter, Arial, sans-serif' },
  { group: 'sans', name: 'Lucida Sans', value: "'Lucida Sans Unicode', 'Lucida Grande', sans-serif" },
  { group: 'sans', name: 'Roboto', value: 'Roboto, Arial, sans-serif' },
  { group: 'sans', name: 'San Francisco', value: "-apple-system, 'SF Pro Text', system-ui, sans-serif" },
  { group: 'sans', name: 'Tahoma', value: 'Tahoma, Geneva, sans-serif' },
  { group: 'sans', name: 'Trebuchet MS', value: "'Trebuchet MS', sans-serif" },
  { group: 'sans', name: 'Ubuntu', value: 'Ubuntu, Arial, sans-serif' },
  { group: 'sans', name: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { group: 'serif', name: 'Cambria', value: 'Cambria, Georgia, serif' },
  { group: 'serif', name: 'Constantia', value: 'Constantia, Georgia, serif' },
  { group: 'serif', name: 'Georgia', value: 'Georgia, serif' },
  { group: 'serif', name: 'Palatino', value: "'Palatino Linotype', Palatino, serif" },
  { group: 'serif', name: 'Sitka', value: "'Sitka Text', Georgia, serif" },
  { group: 'serif', name: 'Times New Roman', value: "'Times New Roman', Times, serif" },
  { group: 'mono', name: 'Cascadia Code', value: "'Cascadia Code', Consolas, monospace" },
  { group: 'mono', name: 'Consolas', value: 'Consolas, monospace' },
  { group: 'mono', name: 'Courier New', value: "'Courier New', monospace" },
  { group: 'mono', name: 'JetBrains Mono', value: "'JetBrains Mono', Consolas, monospace" },
  { group: 'mono', name: 'Lucida Console', value: "'Lucida Console', monospace" },
  { group: 'display', name: 'Comic Sans MS', value: "'Comic Sans MS', cursive" },
  { group: 'display', name: 'Impact', value: 'Impact, sans-serif' },
  { group: 'display', name: 'Segoe Print', value: "'Segoe Print', cursive" }
];

const state = {
  defaults: null,
  form: null, // copia editable de los ajustes
  errors: {}, // campo → clave i18n
  recording: null, // { row, key, kind }
  attachments: [] // data URLs PNG
};

/* ------------------------------ utilidades ------------------------------ */

function setStatus(el, key, params, isError = false) {
  el.className = isError ? 'status error' : 'status';
  el.textContent = key ? t(key, params) : '';
}

function deepClone(v) {
  return JSON.parse(JSON.stringify(v));
}

/** Convierte cualquier imagen (data URL) a PNG con un lado máximo razonable. */
function toPng(dataUrl, maxSide = 2560) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * scale));
      c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('image'));
    img.src = dataUrl;
  });
}

/* -------------------------------- atajos -------------------------------- */

function rowValue(row) {
  return row.dataset.tool ? state.form.toolShortcuts[row.dataset.tool] : state.form[row.dataset.field];
}

function setRowValue(row, value) {
  if (row.dataset.tool) state.form.toolShortcuts[row.dataset.tool] = value;
  else state.form[row.dataset.field] = value;
}

function defaultFor(row) {
  return row.dataset.tool ? state.defaults.toolShortcuts[row.dataset.tool] : state.defaults[row.dataset.field];
}

function rowId(row) {
  return row.dataset.tool ? `tool:${row.dataset.tool}` : row.dataset.field;
}

function buildShortcutRows() {
  document.querySelectorAll('.sc-row').forEach((row) => {
    const key = document.createElement('button');
    key.type = 'button';
    key.className = 'sc-key';
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'sc-reset';
    reset.textContent = '↺';
    reset.dataset.i18nTitle = 'settings.reset_one';
    reset.title = t('settings.reset_one');
    const error = document.createElement('div');
    error.className = 'sc-error';
    error.hidden = true;
    row.append(key, reset, error);
    key.addEventListener('click', () => startRecording(row));
    key.addEventListener('mousedown', (e) => {
      if (state.recording && state.recording.row === row && row.dataset.kind === 'queue') {
        const accel = SC.fromMouseEvent(e);
        if (accel && e.button !== 0) {
          e.preventDefault();
          finishRecording(accel);
        }
      }
    });
    key.addEventListener('contextmenu', (e) => {
      if (state.recording && state.recording.row === row) {
        e.preventDefault();
        if (row.dataset.kind === 'queue') finishRecording(SC.fromMouseEvent(e));
      }
    });
    reset.addEventListener('click', () => {
      setRowValue(row, defaultFor(row));
      validateShortcuts();
    });
  });
}

function startRecording(row) {
  if (state.recording) stopRecording();
  state.recording = { row };
  const key = row.querySelector('.sc-key');
  key.classList.add('recording');
  key.textContent = t('settings.press_keys');
  // Los atajos globales se pausan para poder grabar combinaciones que ya están en uso.
  api.pauseGlobalShortcuts(true);
  window.addEventListener('keydown', onRecordKey, true);
  // Para la cola se permite Ctrl/Alt/Shift + clic izquierdo.
  if (row.dataset.kind === 'queue') window.addEventListener('mousedown', onRecordMouse, true);
}

function stopRecording() {
  if (!state.recording) return;
  window.removeEventListener('keydown', onRecordKey, true);
  window.removeEventListener('mousedown', onRecordMouse, true);
  state.recording.row.querySelector('.sc-key').classList.remove('recording');
  state.recording = null;
  api.pauseGlobalShortcuts(false);
  renderShortcuts();
}

function finishRecording(accel) {
  if (!state.recording || !accel) return;
  setRowValue(state.recording.row, accel);
  stopRecording();
  validateShortcuts();
}

function onRecordKey(e) {
  e.preventDefault();
  e.stopPropagation();
  const { row } = state.recording;
  if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey) return stopRecording();
  if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey && !e.shiftKey && row.dataset.kind !== 'tool') {
    setRowValue(row, defaultFor(row));
    stopRecording();
    return validateShortcuts();
  }
  const accel = SC.fromKeyboardEvent(e);
  if (!accel) {
    const mods = [e.ctrlKey || e.metaKey ? 'CommandOrControl' : null, e.altKey ? 'Alt' : null, e.shiftKey ? 'Shift' : null].filter(Boolean);
    row.querySelector('.sc-key').textContent = mods.length ? `${SC.format(mods.join('+') + '+', api.platform)} …` : t('settings.press_keys');
    return undefined;
  }
  return finishRecording(accel);
}

function onRecordMouse(e) {
  const { row } = state.recording;
  if (!row.querySelector('.sc-key').contains(e.target)) return;
  if (e.button === 0 && !(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey)) return; // clic simple = solo activar
  e.preventDefault();
  e.stopPropagation();
  finishRecording(SC.fromMouseEvent(e));
}

function validateShortcuts() {
  const errors = {};
  document.querySelectorAll('.sc-row').forEach((row) => {
    const err = SC.validate(rowValue(row), row.dataset.kind);
    if (err) errors[rowId(row)] = { key: err };
  });
  const globals = {};
  SC.GLOBAL_FIELDS.forEach((f) => { globals[f] = state.form[f]; });
  const tools = {};
  TOOL_IDS.forEach((id) => { tools[`tool:${id}`] = state.form.toolShortcuts[id]; });
  [SC.findConflicts(globals), SC.findConflicts(tools)].forEach((conflicts) => {
    Object.entries(conflicts).forEach(([field, other]) => {
      if (!errors[field]) errors[field] = { key: 'shortcuts.error_conflict', other };
    });
  });
  state.errors = errors;
  renderShortcuts();
  $('btn-save').disabled = Object.keys(errors).length > 0;
  return errors;
}

function rowLabel(id) {
  const row = id.startsWith('tool:')
    ? document.querySelector(`.sc-row[data-tool="${id.slice(5)}"]`)
    : document.querySelector(`.sc-row[data-field="${id}"]`);
  return row ? row.querySelector('span').textContent : id;
}

function renderShortcuts() {
  document.querySelectorAll('.sc-row').forEach((row) => {
    const key = row.querySelector('.sc-key');
    const error = row.querySelector('.sc-error');
    const err = state.errors[rowId(row)];
    if (!state.recording || state.recording.row !== row) key.textContent = SC.format(rowValue(row), api.platform);
    key.classList.toggle('invalid', Boolean(err));
    error.hidden = !err;
    error.textContent = err ? t(err.key, { other: err.other ? rowLabel(err.other) : '' }) : '';
    row.querySelector('.sc-reset').hidden = SC.normalize(rowValue(row)) === SC.normalize(defaultFor(row));
  });
}

/* ------------------------------- fuentes -------------------------------- */

const fontAvailable = (() => {
  const ctx = document.createElement('canvas').getContext('2d');
  const sample = 'mmmmmmmmmmlliWWQ@#0123';
  const width = (font) => { ctx.font = `32px ${font}`; return ctx.measureText(sample).width; };
  const base = ['monospace', 'serif', 'sans-serif'].map((b) => [b, width(b)]);
  return (stack) => {
    const first = stack.split(',')[0].trim();
    if (first.startsWith('-apple')) return api.platform === 'darwin';
    return base.some(([b, w]) => width(`${first}, ${b}`) !== w);
  };
})();

function renderFontList(filter = '') {
  const list = $('font-list');
  list.textContent = '';
  const q = filter.trim().toLowerCase();
  let lastGroup = null;
  FONTS.filter((f) => f.available && (!q || f.name.toLowerCase().includes(q))).forEach((f) => {
    if (f.group !== lastGroup) {
      lastGroup = f.group;
      const g = document.createElement('div');
      g.className = 'font-group';
      g.textContent = t(`settings.font_group_${f.group}`);
      list.appendChild(g);
    }
    const opt = document.createElement('div');
    opt.className = 'font-option';
    opt.setAttribute('role', 'option');
    opt.tabIndex = -1;
    opt.dataset.value = f.value;
    opt.setAttribute('aria-selected', String(f.value === state.form.fontFamily));
    const name = document.createElement('span');
    name.className = 'name';
    name.style.fontFamily = f.value;
    name.textContent = f.name;
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = 'Aa Bb 123';
    tag.style.fontFamily = f.value;
    opt.append(name, tag);
    opt.addEventListener('click', () => chooseFont(f.value));
    list.appendChild(opt);
  });
  if (!list.children.length) {
    const empty = document.createElement('div');
    empty.className = 'font-group';
    empty.textContent = t('settings.font_none');
    list.appendChild(empty);
  }
}

function fontName(value) {
  const f = FONTS.find((x) => x.value === value);
  return f ? f.name : value.split(',')[0].replace(/['"]/g, '');
}

function chooseFont(value) {
  state.form.fontFamily = value;
  $('font-current').textContent = fontName(value);
  $('font-current').style.fontFamily = value;
  $('font-preview').style.fontFamily = value;
  I18n.applyFont(value);
  closeFontPicker();
}

function openFontPicker() {
  $('font-popover').hidden = false;
  $('font-search').value = '';
  renderFontList();
  $('font-search').focus();
  const selected = $('font-list').querySelector('[aria-selected="true"]');
  if (selected) selected.scrollIntoView({ block: 'center' });
}

function closeFontPicker() {
  $('font-popover').hidden = true;
}

function setupFontPicker() {
  FONTS.forEach((f) => { f.available = f.group === 'bundled' || fontAvailable(f.value); });
  $('font-trigger').addEventListener('click', (e) => {
    e.stopPropagation();
    if ($('font-popover').hidden) openFontPicker();
    else closeFontPicker();
  });
  $('font-popover').addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', closeFontPicker);
  $('font-search').addEventListener('input', (e) => renderFontList(e.target.value));
  $('font-search').addEventListener('keydown', (e) => {
    const opts = [...$('font-list').querySelectorAll('.font-option')];
    const idx = opts.findIndex((o) => o.classList.contains('focused'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = e.key === 'ArrowDown' ? Math.min(opts.length - 1, idx + 1) : Math.max(0, idx - 1);
      opts.forEach((o) => o.classList.remove('focused'));
      if (opts[next]) {
        opts[next].classList.add('focused');
        opts[next].scrollIntoView({ block: 'nearest' });
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const pick = opts[idx >= 0 ? idx : 0];
      if (pick) chooseFont(pick.dataset.value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeFontPicker();
      $('font-trigger').focus();
    }
  });
}

/* ------------------------------- colores -------------------------------- */

function renderColors() {
  const list = $('colors-list');
  list.textContent = '';
  state.form.customColors.forEach((c, idx) => {
    const row = document.createElement('div');
    row.className = 'color-row';
    const hex = document.createElement('input');
    hex.type = 'color';
    hex.value = c.hex;
    hex.addEventListener('input', () => { state.form.customColors[idx].hex = hex.value; });
    const name = document.createElement('input');
    name.type = 'text';
    name.maxLength = 40;
    name.value = c.name;
    name.placeholder = t('settings.color_name');
    name.addEventListener('input', () => { state.form.customColors[idx].name = name.value; });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'ghost';
    del.textContent = '✕';
    del.title = t('common.delete');
    del.disabled = state.form.customColors.length <= 1;
    del.addEventListener('click', () => {
      state.form.customColors.splice(idx, 1);
      renderColors();
    });
    row.append(hex, name, del);
    list.appendChild(row);
  });
  $('btn-add-color').disabled = state.form.customColors.length >= MAX_COLORS;
}

/* ------------------------------ formulario ------------------------------ */

function fillForm() {
  const s = state.form;
  $('lang-select').value = s.language;
  chooseFont(s.fontFamily);
  $('opt-dimensions').checked = s.captureOptions.showDimensions;
  $('opt-crosshair').checked = s.captureOptions.showCrosshair;
  $('opt-hide-toolbar').checked = s.captureOptions.hideToolbarOnCapture;
  $('opt-auto-update').checked = Boolean(s.autoCheckUpdates);
  $('vid-resolution').value = s.videoSettings.resolution;
  $('vid-fps').value = String(s.videoSettings.fps);
  $('vid-bitrate').value = s.videoSettings.bitrate;
  $('vid-audio').value = s.videoSettings.audio;
  renderColors();
  validateShortcuts();
}

function collectForm() {
  const s = deepClone(state.form);
  s.language = $('lang-select').value;
  s.captureOptions = {
    showDimensions: $('opt-dimensions').checked,
    showCrosshair: $('opt-crosshair').checked,
    hideToolbarOnCapture: $('opt-hide-toolbar').checked
  };
  s.autoCheckUpdates = $('opt-auto-update').checked;
  s.videoSettings = {
    resolution: $('vid-resolution').value,
    fps: Number($('vid-fps').value),
    bitrate: $('vid-bitrate').value,
    audio: $('vid-audio').value
  };
  s.customColors = s.customColors.map((c) => ({ hex: c.hex, name: c.name.trim() || 'Color' }));
  return s;
}

async function save() {
  if (Object.keys(validateShortcuts()).length) return;
  setStatus($('status'), null);
  const res = await api.updateSettings(collectForm());
  if (res && res.ok) {
    setStatus($('status'), 'settings.saved');
    setTimeout(() => window.close(), 500);
    return;
  }
  if (res && res.field) {
    state.errors[res.field] = { key: res.errorKey || 'shortcuts.error_register' };
    renderShortcuts();
  }
  setStatus($('status'), res && res.errorKey ? res.errorKey : 'shortcuts.error_register', null, true);
}

/* ------------------------------- reporte -------------------------------- */

function renderAttachments() {
  const grid = $('rp-attachments');
  grid.textContent = '';
  state.attachments.forEach((src, idx) => {
    const box = document.createElement('div');
    box.className = 'attach';
    const img = document.createElement('img');
    img.src = src;
    img.alt = `#${idx + 1}`;
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = '✕';
    del.title = t('common.delete');
    del.addEventListener('click', () => {
      state.attachments.splice(idx, 1);
      renderAttachments();
    });
    box.append(img, del);
    grid.appendChild(box);
  });
  const full = state.attachments.length >= MAX_ATTACHMENTS;
  $('rp-add-file').disabled = full;
  $('rp-add-queue').disabled = full;
}

async function addAttachment(dataUrl) {
  if (state.attachments.length >= MAX_ATTACHMENTS) return;
  try {
    state.attachments.push(await toPng(dataUrl));
    renderAttachments();
  } catch (_err) {
    setStatus($('rp-status'), 'report.image_error', null, true);
  }
}

function setupReport() {
  $('rp-add-file').addEventListener('click', () => $('rp-file').click());
  $('rp-file').addEventListener('change', (e) => {
    [...e.target.files].slice(0, MAX_ATTACHMENTS).forEach((file) => {
      if (!/^image\/(png|jpeg)$/.test(file.type) || file.size > 20 * 1024 * 1024) return;
      const reader = new FileReader();
      reader.onload = () => addAttachment(reader.result);
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  });
  $('rp-add-queue').addEventListener('click', async () => {
    const pick = $('rp-queue-pick');
    if (!pick.hidden) {
      pick.hidden = true;
      return;
    }
    const items = await api.listQueue();
    pick.textContent = '';
    if (!items.length) {
      const empty = document.createElement('span');
      empty.className = 'hint';
      empty.textContent = t('report.queue_empty');
      pick.appendChild(empty);
    }
    items.slice().reverse().forEach((item) => {
      const img = document.createElement('img');
      img.src = item.dataUrl;
      img.alt = '';
      img.addEventListener('click', () => addAttachment(item.dataUrl));
      pick.appendChild(img);
    });
    pick.hidden = false;
  });
  document.querySelectorAll('.rp-send').forEach((btn) => btn.addEventListener('click', async () => {
    const payload = {
      title: $('rp-title').value.trim(),
      description: $('rp-desc').value.trim(),
      steps: $('rp-steps').value.trim(),
      contact: $('rp-contact').value.trim(),
      includeSystemInfo: $('rp-sysinfo').checked,
      language: I18n.language,
      images: state.attachments.slice()
    };
    if (!payload.title || !payload.description) {
      setStatus($('rp-status'), 'report.missing_fields', null, true);
      return;
    }
    if (payload.contact && !$('rp-contact').checkValidity()) {
      setStatus($('rp-status'), 'report.invalid_email', null, true);
      return;
    }
    document.querySelectorAll('.rp-send').forEach((b) => { b.disabled = true; });
    setStatus($('rp-status'), 'report.preparing');
    const res = await api.submitBugReport(payload, btn.dataset.client);
    document.querySelectorAll('.rp-send').forEach((b) => { b.disabled = false; });
    if (res && res.ok) setStatus($('rp-status'), res.clipboard ? 'report.ready_clipboard' : 'report.ready', { count: payload.images.length });
    else setStatus($('rp-status'), 'report.failed', null, true);
  }));
}

/* -------------------------------- inicio -------------------------------- */

function selectTab(tab) {
  const btn = document.querySelector(`.nav-btn[data-tab="${tab}"]`) || document.querySelector('.nav-btn');
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b === btn));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${btn.dataset.tab}`));
}

async function init() {
  const [settings, defaults] = await Promise.all([api.getSettings(), api.getDefaultSettings()]);
  state.defaults = defaults;
  state.form = deepClone(settings);
  I18n.applySettings(settings);
  buildShortcutRows();
  setupFontPicker();
  setupReport();
  fillForm();
  renderAttachments();
  $('app-version').textContent = `Klipex v${api.version}`;

  document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => selectTab(b.dataset.tab)));
  $('lang-select').addEventListener('change', (e) => I18n.setLanguage(e.target.value));
  $('btn-add-color').addEventListener('click', () => {
    if (state.form.customColors.length >= MAX_COLORS) return;
    state.form.customColors.push({ hex: '#3499cb', name: '' });
    renderColors();
  });
  $('btn-reset').addEventListener('click', () => {
    const keep = { language: state.form.language };
    state.form = { ...deepClone(state.defaults), ...keep };
    fillForm();
    setStatus($('status'), 'settings.defaults_loaded');
  });
  $('btn-check-updates').addEventListener('click', () => api.checkForUpdates());
  $('btn-cancel').addEventListener('click', () => window.close());
  $('btn-save').addEventListener('click', save);
  // Al cambiar de idioma se re-pintan los textos generados por JS.
  I18n.onChange(() => {
    renderShortcuts();
    renderColors();
    renderFontList($('font-search').value);
  });

  const qs = new URLSearchParams(window.location.search);
  selectTab(qs.get('tab') || 'general');
  if (qs.get('single') === '1') document.body.classList.add('single');
}

init();
