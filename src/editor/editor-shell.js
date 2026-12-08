'use strict';

(function () {
  const drawer = document.getElementById('editor-queue-drawer');
  function renderDrawer(items) {
    const list = Array.isArray(items) ? items : [];
    drawer.innerHTML = '';
    drawer.classList.toggle('empty', list.length === 0);
    if (list.length === 0) {
      const wrapper = document.querySelector('.canvas-wrapper');
      if (wrapper) wrapper.classList.remove('has-image');
    }
    list.forEach((item, idx) => {
      const el = document.createElement('div');
      el.className = 'eq-thumb';
      const img = document.createElement('img');
        if (typeof item.dataUrl === 'string' && item.dataUrl.startsWith('data:image/')) img.src = item.dataUrl;
        img.alt = `#${idx + 1}`;
        const label = document.createElement('span');
        label.textContent = `#${idx + 1}`;
        el.append(img, label);
      el.addEventListener('click', () => window.electronAPI.editQueueItem(item.id));
      drawer.appendChild(el);
    });
  }
  if (window.electronAPI && window.electronAPI.onScreenshotCaptured) {
    window.electronAPI.onScreenshotCaptured((dataUrl) => {
      const wrapper = document.querySelector('.canvas-wrapper');
      if (wrapper) wrapper.classList.toggle('has-image', Boolean(dataUrl));
    });
  }
  if (window.electronAPI && window.electronAPI.onQueueUpdated) {
    window.electronAPI.onQueueUpdated(renderDrawer);
    window.electronAPI.listQueue().then(renderDrawer);
  }

  let toolShortcuts = { select: 'V', arrow: '1', rect: '2', pen: '3', text: '4', step: '5', blur: '6' };
  function updateEditorToolTitles() {
    document.querySelectorAll('[data-tool]').forEach((btn) => {
      const rawTool = btn.getAttribute('data-tool');
      const tool = rawTool === 'highlighter' ? 'highlight' : rawTool;
      const source = btn.dataset.i18nTitle && window.KlipexI18n ? window.KlipexI18n.t(btn.dataset.i18nTitle) : (btn.dataset.baseTitle || btn.title);
      const base = source.replace(/\s*\([^)]*\)$/, '') || btn.textContent.trim();
      btn.dataset.baseTitle = base;
      const sc = toolShortcuts[tool];
      btn.title = sc ? `${base} (${sc})` : base;
    });
  }
  function applyCustomColors(colors) {
    if (!Array.isArray(colors) || !colors.length) return;
    const dots = document.querySelectorAll('.color-dot');
    colors.forEach((c, idx) => {
      if (dots[idx]) {
        dots[idx].dataset.color = c.hex;
        dots[idx].style.background = c.hex;
        dots[idx].title = c.name || c.hex;
      }
    });
  }
  const rgbPicker = document.getElementById('editor-rgb-picker');
  if (rgbPicker) {
    rgbPicker.addEventListener('input', (e) => {
      const activeDot = document.querySelector('.color-dot.active') || document.querySelector('.color-dot');
      if (activeDot) {
        activeDot.dataset.color = e.target.value;
        activeDot.style.background = e.target.value;
        activeDot.click();
      }
    });
  }
  if (window.electronAPI && window.electronAPI.getSettings) {
    window.electronAPI.getSettings().then((s) => {
      if (s && s.toolShortcuts) toolShortcuts = { ...toolShortcuts, ...s.toolShortcuts };
      if (s && s.customColors) applyCustomColors(s.customColors);
      updateEditorToolTitles();
    });
  }
  if (window.KlipexI18n) window.KlipexI18n.onChange(() => updateEditorToolTitles());
  if (window.electronAPI && window.electronAPI.onSettingsUpdated) {
    window.electronAPI.onSettingsUpdated((s) => {
      if (s && s.toolShortcuts) toolShortcuts = { ...toolShortcuts, ...s.toolShortcuts };
      if (s && s.customColors) applyCustomColors(s.customColors);
      updateEditorToolTitles();
    });
  }
  // Alt no debe activar el menú de la ventana: evita que el foco salga del editor al capturar.
  const swallowAlt = (e) => { if (e.key === 'Alt') e.preventDefault(); };
  window.addEventListener('keydown', swallowAlt, { capture: true });
  window.addEventListener('keyup', swallowAlt, { capture: true });
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable)) return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const key = e.key.toLowerCase();
      const matchedTool = Object.keys(toolShortcuts).find(
        (tool) => String(toolShortcuts[tool] || '').toLowerCase() === key
      );
      if (matchedTool) {
        const selector = matchedTool === 'highlight'
          ? '[data-tool="highlight"], [data-tool="highlighter"]'
          : `[data-tool="${matchedTool}"]`;
        const btn = document.querySelector(selector);
        if (btn) { e.preventDefault(); btn.click(); }
      }
    }
  });
  const byId = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
  byId('menu-shortcuts', () => window.electronAPI?.openSettings('shortcuts', true));
  byId('menu-video-cfg', () => window.electronAPI?.openSettings('video', true));
  byId('menu-colors', () => window.electronAPI?.openSettings('colors', true));
  byId('menu-general-cfg', () => window.electronAPI?.openSettings('general', true));

  const toolbarEl = document.querySelector('.toolbar');
  if (toolbarEl) {
    toolbarEl.addEventListener('wheel', (e) => {
      if (e.shiftKey) {
        e.preventDefault();
        toolbarEl.scrollLeft += e.deltaY;
      }
    }, { passive: false });
  }

  const btnOcr = document.getElementById('btn-ocr');
  if (btnOcr) {
    // OCR: selector de texto sobre la imagen; solo se copia lo que el usuario elige.
    btnOcr.addEventListener('click', () => {
      const canvas = document.getElementById('editor-canvas');
      if (!canvas || !canvas.width || !window.KlipexOcrOverlay) return;
      if (typeof render === 'function') render(false);
      const dataUrl = canvas.toDataURL('image/png');
      if (typeof render === 'function') render(true);
      window.KlipexOcrOverlay.open({ dataUrl, getTargetRect: () => canvas.getBoundingClientRect() });
    });
  }
})();
