'use strict';

/**
 * Panel "Diseño" del editor: marco decorativo y leyenda de pasos numerados.
 *
 * Se apoya en el estado global de editor.js (canvas, annotations, zoom, render, saveHistory).
 * El texto de cada paso se guarda en la propia anotación (`label`), así que entra en
 * deshacer/rehacer y viaja con cada captura de la cola.
 * La exportación final la hace KlipexCompose.compose (marco + leyenda a tamaño real).
 */
(function () {
  const Compose = window.KlipexCompose;
  const I18n = window.KlipexI18n;
  const STORAGE_KEY = 'klipex.editor.design';
  const $ = (id) => document.getElementById(id);

  const panel = $('design-panel');
  const toggleBtn = $('btn-design');
  const preview = $('frame-preview');
  const legendPreview = $('legend-preview');
  const stepsList = $('dp-steps');

  let options = Compose.sanitize(load());

  function load() {
    try {
      return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}');
    } catch (_e) {
      return {};
    }
  }
  function persist() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(options)); } catch (_e) { /* sin almacenamiento */ }
  }
  function setOption(key, value) {
    options = Compose.sanitize({ ...options, [key]: value });
    persist();
    syncControls();
    refreshPreview();
  }

  const steps = () => annotations
    .filter((s) => s.type === 'step')
    .sort((a, b) => a.number - b.number);
  const legendSteps = () => steps().map((s) => ({ number: s.number, color: s.color, label: s.label || '' }));

  // ---------------------------------------------------------------- controles
  const bgWrap = $('dp-backgrounds');
  Compose.BACKGROUNDS.forEach((bg) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.bg = bg.id;
    b.title = I18n.t(`editor.bg_${bg.id}`);
    if (bg.stops) b.style.background = `linear-gradient(135deg, ${bg.stops[0]}, ${bg.stops[1]})`;
    else b.classList.add('none');
    b.addEventListener('click', () => setOption('background', bg.id));
    bgWrap.appendChild(b);
  });

  $('dp-frame').addEventListener('change', (e) => setOption('frame', e.target.checked));
  $('dp-shadow').addEventListener('change', (e) => setOption('shadow', e.target.checked));
  $('dp-legend').addEventListener('change', (e) => setOption('legend', e.target.checked));
  $('dp-padding').addEventListener('input', (e) => setOption('padding', Number(e.target.value)));
  $('dp-radius').addEventListener('input', (e) => setOption('radius', Number(e.target.value)));
  panel.querySelectorAll('[data-pos]').forEach((b) => b.addEventListener('click', () => setOption('legendPosition', b.dataset.pos)));
  panel.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => setOption('legendTheme', b.dataset.theme)));

  function syncControls() {
    $('dp-frame').checked = options.frame;
    $('dp-shadow').checked = options.shadow;
    $('dp-legend').checked = options.legend;
    $('dp-padding').value = String(options.padding);
    $('dp-radius').value = String(options.radius);
    $('dp-padding-out').textContent = `${options.padding}%`;
    $('dp-radius-out').textContent = String(options.radius);
    $('dp-frame-opts').classList.toggle('disabled', !options.frame);
    $('dp-legend-opts').classList.toggle('disabled', !options.legend);
    bgWrap.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.bg === options.background));
    panel.querySelectorAll('[data-pos]').forEach((b) => b.classList.toggle('on', b.dataset.pos === options.legendPosition));
    panel.querySelectorAll('[data-theme]').forEach((b) => b.classList.toggle('on', b.dataset.theme === options.legendTheme));
  }

  function setPanelOpen(open) {
    panel.classList.toggle('hidden', !open);
    toggleBtn.setAttribute('aria-pressed', String(open));
    if (open) renderStepsList();
    requestAnimationFrame(() => { if (typeof fitBaseCanvasSize === 'function') fitBaseCanvasSize(); refreshPreview(); });
  }
  toggleBtn.addEventListener('click', () => setPanelOpen(panel.classList.contains('hidden')));

  // ---------------------------------------------------------------- lista de pasos
  let stepsSignature = '';
  function renderStepsList(force) {
    const list = steps();
    const signature = list.map((s) => `${s.id}:${s.number}:${s.color}`).join('|');
    if (!force && signature === stepsSignature) return;
    stepsSignature = signature;
    stepsList.replaceChildren();
    $('dp-steps-empty').hidden = list.length > 0;
    list.forEach((shape) => {
      const li = document.createElement('li');
      const num = document.createElement('span');
      num.className = 'num';
      num.style.background = shape.color;
      num.textContent = String(shape.number);
      const area = document.createElement('textarea');
      area.rows = 2;
      area.value = shape.label || '';
      area.placeholder = I18n.t('editor.step_placeholder', { n: shape.number });
      area.addEventListener('input', () => {
        const target = annotations.find((s) => s.id === shape.id);
        if (target) target.label = area.value;
        refreshPreview();
      });
      area.addEventListener('change', () => saveHistory());
      // Las teclas escritas aquí no deben activar herramientas ni atajos del editor.
      area.addEventListener('keydown', (e) => e.stopPropagation());
      li.append(num, area);
      stepsList.appendChild(li);
    });
  }

  // ---------------------------------------------------------------- vista previa
  function refreshPreview() {
    if (!preview || !canvas.width) return;
    const shown = canvas.getBoundingClientRect().width || canvas.width;
    const s = shown / canvas.width;
    const list = options.legend ? legendSteps() : [];
    const showLegend = list.length > 0;
    const layout = Compose.computeLayout(canvas.width, canvas.height, options, showLegend ? { width: 1, height: 1 } : null);
    const bg = Compose.BACKGROUNDS.find((b) => b.id === options.background);
    preview.classList.toggle('framed', options.frame);
    preview.classList.toggle('bottom', options.legendPosition === 'bottom');
    preview.style.setProperty('--fp-pad', options.frame ? `${Math.round(layout.pad * s)}px` : '0px');
    preview.style.setProperty('--fp-gap', showLegend ? `${Math.max(10, Math.round(layout.pad * s * 0.6))}px` : '0px');
    preview.style.setProperty('--fp-bg', options.frame && bg && bg.stops ? `linear-gradient(135deg, ${bg.stops[0]}, ${bg.stops[1]})` : 'transparent');
    preview.style.setProperty('--fp-radius', options.frame ? `${Math.round(options.radius * s)}px` : '0px');
    preview.style.setProperty('--fp-shadow', options.frame && options.shadow ? '0 10px 30px rgba(0,0,0,.4)' : 'none');

    legendPreview.classList.toggle('hidden', !showLegend);
    legendPreview.classList.toggle('dark', options.legendTheme === 'dark');
    legendPreview.replaceChildren();
    list.forEach((step) => {
      const li = document.createElement('li');
      const num = document.createElement('span');
      num.className = 'num';
      num.style.background = step.color;
      num.textContent = String(step.number);
      const txt = document.createElement('span');
      txt.className = 'txt';
      txt.textContent = step.label;
      li.append(num, txt);
      legendPreview.appendChild(li);
    });
  }

  // Engancha el render y el zoom del editor para mantener todo sincronizado.
  let pending = false;
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (!panel.classList.contains('hidden')) renderStepsList();
      refreshPreview();
    });
  };
  const baseRender = window.render;
  window.render = function patchedRender(...args) {
    const result = baseRender.apply(this, args);
    schedule();
    return result;
  };
  const baseZoom = window.applyEditorZoom;
  window.applyEditorZoom = function patchedZoom(...args) {
    const result = baseZoom.apply(this, args);
    schedule();
    return result;
  };
  window.addEventListener('resize', schedule);

  I18n.onChange(() => {
    bgWrap.querySelectorAll('button').forEach((b) => { b.title = I18n.t(`editor.bg_${b.dataset.bg}`); });
    renderStepsList(true);
  });

  /** Lienzo final para copiar o guardar (marco + leyenda si están activos). */
  function exportCanvas(source) {
    return Compose.compose(source, options, legendSteps());
  }

  window.KlipexDesign = { exportCanvas, refresh: schedule, get options() { return { ...options }; } };
  syncControls();
  schedule();
})();
