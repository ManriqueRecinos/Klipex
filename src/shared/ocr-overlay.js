'use strict';

/**
 * Selector de texto OCR sobre una imagen (recorte y editor).
 *
 *   KlipexOcrOverlay.open({ dataUrl, getTargetRect })
 *
 * - `dataUrl`: PNG exacto que se analiza (lo que el usuario ve en pantalla).
 * - `getTargetRect()`: DOMRect (coordenadas de ventana) donde se muestra esa imagen.
 *
 * Muestra una caja por palabra detectada. El usuario elige el texto:
 *   arrastrar = seleccionar área · clic = una palabra · Ctrl/Shift+clic = añadir
 *   doble clic = línea completa · Ctrl+A = todo · Ctrl+C / botón = copiar · Esc = cerrar.
 * Solo se copia lo seleccionado (nunca todo el texto de forma automática).
 */
(function () {
  const sel = window.KlipexOcrSelection;
  const t = (key, params) => (window.KlipexI18n ? window.KlipexI18n.t(key, params) : key);
  let active = null;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(t('ocr.image_error')));
      img.src = dataUrl;
    });
  }

  /** Amplía capturas pequeñas antes del OCR: mejora mucho la precisión con texto de pantalla. */
  async function prepareForOcr(dataUrl) {
    const img = await loadImage(dataUrl);
    const scale = sel.upscaleFactor(img.naturalWidth, img.naturalHeight);
    if (scale === 1) return { dataUrl, width: img.naturalWidth, height: img.naturalHeight, scale };
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: img.naturalWidth,
      height: img.naturalHeight,
      scale: canvas.width / img.naturalWidth
    };
  }

  function close() {
    if (!active) return;
    cancelAnimationFrame(active.raf);
    window.removeEventListener('keydown', active.onKey, true);
    active.backdrop.remove();
    active.panel.remove();
    active.hint.remove();
    const done = active.onClose;
    active = null;
    if (typeof done === 'function') done();
  }

  async function open({ dataUrl, getTargetRect, onClose }) {
    close();
    const backdrop = el('div', 'kx-ocr-backdrop');
    const layer = el('div', 'kx-ocr-layer');
    const marquee = el('div', 'kx-ocr-marquee');
    marquee.hidden = true;
    backdrop.append(layer, marquee);

    const panel = el('div', 'kx-ocr-panel');
    const status = el('span', 'kx-ocr-status', t('ocr.recognizing'));
    const preview = el('span', 'kx-ocr-preview', '');
    const btnAll = el('button', '', t('ocr.select_all'));
    const btnCopy = el('button', 'primary', t('ocr.copy_selection'));
    const btnClose = el('button', '', t('ocr.close'));
    btnAll.disabled = true;
    btnCopy.disabled = true;
    panel.append(status, preview, btnAll, btnCopy, btnClose);
    const hint = el('div', 'kx-ocr-hint', t('ocr.hint'));
    hint.hidden = true;
    document.body.append(backdrop, panel, hint);

    const state = { backdrop, panel, hint, words: [], selected: new Set(), boxes: new Map(), raf: 0, onClose, drag: null };
    active = state;

    const position = () => {
      if (active !== state) return;
      const r = getTargetRect();
      Object.assign(layer.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      state.raf = requestAnimationFrame(position);
    };
    position();

    const refresh = () => {
      state.boxes.forEach((box, id) => box.classList.toggle('selected', state.selected.has(id)));
      const text = sel.selectionText(state.words, Array.from(state.selected));
      const count = state.selected.size;
      status.textContent = count ? t('ocr.selected', { count }) : t('ocr.detected', { count: state.words.length });
      preview.textContent = text.replace(/\n/g, ' ⏎ ');
      btnCopy.disabled = count === 0;
      return text;
    };

    const copy = async () => {
      const text = sel.selectionText(state.words, Array.from(state.selected));
      if (!text) return;
      const res = await window.electronAPI.copyText(text);
      status.textContent = res && res.ok ? t('ocr.copied') : t('ocr.copy_failed');
    };

    const selectAll = () => {
      state.selected = new Set(state.words.map((w) => w.id));
      refresh();
    };

    btnClose.addEventListener('click', close);
    btnCopy.addEventListener('click', copy);
    btnAll.addEventListener('click', selectAll);
    panel.addEventListener('mousedown', (e) => e.stopPropagation());

    state.onKey = (e) => {
      if (active !== state) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (e.key === 'Escape' || (mod && key === 'c') || (mod && key === 'a')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === 'Escape') close();
        else if (key === 'c') copy();
        else selectAll();
        return;
      }
      // El resto de atajos de la vista quedan bloqueados mientras el selector está abierto.
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', state.onKey, true);

    // Selección por arrastre (marquee) sobre la capa.
    const toNorm = (clientX, clientY) => {
      const r = getTargetRect();
      return { x: (clientX - r.left) / Math.max(1, r.width), y: (clientY - r.top) / Math.max(1, r.height) };
    };
    backdrop.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || e.target.classList.contains('kx-ocr-word')) return;
      e.preventDefault();
      e.stopPropagation();
      const additive = e.shiftKey || e.ctrlKey || e.metaKey;
      state.drag = { start: { x: e.clientX, y: e.clientY }, base: additive ? new Set(state.selected) : new Set() };
      if (!additive) {
        state.selected = new Set();
        refresh();
      }
    });
    backdrop.addEventListener('mousemove', (e) => {
      if (!state.drag) return;
      const { start, base } = state.drag;
      Object.assign(marquee.style, {
        left: `${Math.min(start.x, e.clientX)}px`,
        top: `${Math.min(start.y, e.clientY)}px`,
        width: `${Math.abs(e.clientX - start.x)}px`,
        height: `${Math.abs(e.clientY - start.y)}px`
      });
      marquee.hidden = false;
      const rect = sel.rectFromPoints(toNorm(start.x, start.y), toNorm(e.clientX, e.clientY));
      state.selected = new Set([...base, ...sel.wordsInRect(state.words, rect)]);
      refresh();
    });
    const endDrag = () => {
      state.drag = null;
      marquee.hidden = true;
    };
    backdrop.addEventListener('mouseup', endDrag);
    backdrop.addEventListener('mouseleave', endDrag);
    backdrop.addEventListener('contextmenu', (e) => e.preventDefault());

    try {
      const prepared = await prepareForOcr(dataUrl);
      const res = await window.electronAPI.extractTextOcr(prepared.dataUrl);
      if (active !== state) return;
      if (!res || !res.ok) throw new Error((res && res.error) || t('ocr.error'));
      state.words = sel.buildWords(res.lines, prepared.width, prepared.height, prepared.scale);
      if (!state.words.length) {
        status.textContent = t('ocr.no_text');
        return;
      }
      state.words.forEach((w) => {
        const box = el('span', 'kx-ocr-word');
        box.title = w.text;
        Object.assign(box.style, { left: `${w.x * 100}%`, top: `${w.y * 100}%`, width: `${w.w * 100}%`, height: `${w.h * 100}%` });
        box.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.shiftKey || e.ctrlKey || e.metaKey) {
            if (state.selected.has(w.id)) state.selected.delete(w.id);
            else state.selected.add(w.id);
          } else {
            state.selected = new Set([w.id]);
          }
          refresh();
        });
        box.addEventListener('dblclick', (e) => {
          e.preventDefault();
          sel.lineIds(state.words, w.line).forEach((id) => state.selected.add(id));
          refresh();
        });
        state.boxes.set(w.id, box);
        layer.appendChild(box);
      });
      btnAll.disabled = false;
      hint.hidden = false;
      refresh();
    } catch (err) {
      if (active === state) status.textContent = err.message || t('ocr.error');
    }
  }

  window.KlipexOcrOverlay = { open, close, isOpen: () => active !== null };
})();
