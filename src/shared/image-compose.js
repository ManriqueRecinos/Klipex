'use strict';

/**
 * Composición final de una captura para exportar: marco decorativo (fondo, margen, esquinas
 * redondeadas y sombra) y leyenda de pasos numerados.
 *
 *   KlipexCompose.compose(sourceCanvas, options, steps) → canvas listo para toDataURL()
 *
 * La geometría (layout, ajuste de texto) es pura y tiene tests; el dibujo usa Canvas 2D.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KlipexCompose = api;
})(typeof self !== 'undefined' ? self : this, () => {
  const BACKGROUNDS = [
    { id: 'ocean', stops: ['#0ea5e9', '#6366f1'] },
    { id: 'sunset', stops: ['#f97316', '#ec4899'] },
    { id: 'forest', stops: ['#10b981', '#0ea5e9'] },
    { id: 'grape', stops: ['#8b5cf6', '#ec4899'] },
    { id: 'night', stops: ['#0f172a', '#334155'] },
    { id: 'paper', stops: ['#f8fafc', '#e2e8f0'] },
    { id: 'none', stops: null }
  ];

  const DEFAULTS = Object.freeze({
    frame: false,
    background: 'ocean',
    padding: 8,          // % del lado menor de la captura
    radius: 12,          // px a tamaño real
    shadow: true,
    legend: false,
    legendPosition: 'right',
    legendTheme: 'light'
  });

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  /** Normaliza opciones guardadas o recibidas de la vista. */
  function sanitize(raw) {
    const o = { ...DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) };
    return {
      frame: Boolean(o.frame),
      background: BACKGROUNDS.some((b) => b.id === o.background) ? o.background : DEFAULTS.background,
      padding: clamp(Number(o.padding) || 0, 0, 30),
      radius: clamp(Number(o.radius) || 0, 0, 64),
      shadow: Boolean(o.shadow),
      legend: Boolean(o.legend),
      legendPosition: o.legendPosition === 'bottom' ? 'bottom' : 'right',
      legendTheme: o.legendTheme === 'dark' ? 'dark' : 'light'
    };
  }

  /** Escala tipográfica de la leyenda según el tamaño de la captura (legible en 4K y en recortes pequeños). */
  function legendScale(w, h) {
    return clamp(Math.min(w, h) / 600, 0.75, 2.5);
  }

  /** Parte un texto en líneas que caben en maxWidth (measure(text) → ancho en px). */
  function wrapText(text, maxWidth, measure) {
    const out = [];
    String(text || '').split(/\r?\n/).forEach((paragraph) => {
      const words = paragraph.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); return; }
      let line = '';
      words.forEach((word) => {
        const next = line ? `${line} ${word}` : word;
        if (measure(next) <= maxWidth || !line) {
          // Palabra más larga que la línea: se corta por caracteres.
          if (!line && measure(word) > maxWidth) {
            let chunk = '';
            for (const ch of word) {
              if (measure(chunk + ch) > maxWidth && chunk) { out.push(chunk); chunk = ''; }
              chunk += ch;
            }
            line = chunk;
          } else {
            line = next;
          }
        } else {
          out.push(line);
          line = word;
        }
      });
      out.push(line);
    });
    return out;
  }

  /**
   * Geometría de la leyenda: filas con número y líneas de texto.
   * steps: [{ number, color, label }] (ya ordenados).
   */
  function legendLayout(steps, panelWidth, scale, measure) {
    const pad = Math.round(20 * scale);
    const circle = Math.round(26 * scale);
    const gap = Math.round(12 * scale);
    const lineH = Math.round(20 * scale);
    const rowGap = Math.round(12 * scale);
    const textX = pad + circle + gap;
    const textW = Math.max(40, panelWidth - textX - pad);
    let y = pad;
    const rows = steps.map((s) => {
      const lines = wrapText(s.label || '', textW, measure);
      const height = Math.max(circle, lines.length * lineH);
      const row = { number: s.number, color: s.color, lines, y, height };
      y += height + rowGap;
      return row;
    });
    const height = rows.length ? y - rowGap + pad : 0;
    return { pad, circle, gap, lineH, textX, textW, rows, width: panelWidth, height };
  }

  /**
   * Posiciones finales. w/h: tamaño de la captura. legendSize: { width, height } o null.
   */
  function computeLayout(w, h, options, legendSize) {
    const o = sanitize(options);
    const pad = o.frame ? Math.round((Math.min(w, h) * o.padding) / 100) : 0;
    const gap = legendSize ? Math.round(Math.max(16, pad * 0.6)) : 0;
    let width = w + pad * 2;
    let height = h + pad * 2;
    const image = { x: pad, y: pad, w, h };
    let legend = null;
    if (legendSize) {
      if (o.legendPosition === 'bottom') {
        legend = { x: pad, y: pad + h + gap, w, h: legendSize.height };
        height += gap + legendSize.height;
      } else {
        const lh = Math.max(legendSize.height, 0);
        legend = { x: pad + w + gap, y: pad, w: legendSize.width, h: lh };
        width += gap + legendSize.width;
        height = Math.max(height, pad * 2 + lh);
      }
    }
    return { width, height, image, legend, pad };
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function fontFamily() {
    if (typeof getComputedStyle === 'function' && typeof document !== 'undefined') {
      return getComputedStyle(document.body).fontFamily || 'sans-serif';
    }
    return 'sans-serif';
  }

  /** Crea el lienzo final. steps: [{ number, color, label }]. */
  function compose(source, options, steps = []) {
    const o = sanitize(options);
    const list = o.legend ? steps.filter((s) => Number.isFinite(s.number)).sort((a, b) => a.number - b.number) : [];
    const w = source.width;
    const h = source.height;
    const doc = source.ownerDocument || document;
    const scale = legendScale(w, h);
    const family = fontFamily();
    const measureCanvas = doc.createElement('canvas').getContext('2d');
    measureCanvas.font = `500 ${Math.round(15 * scale)}px ${family}`;
    const measure = (t) => measureCanvas.measureText(t).width;

    let legendGeo = null;
    if (list.length) {
      const panelWidth = o.legendPosition === 'bottom' ? w : Math.round(clamp(w * 0.34, 240 * scale, 460 * scale));
      legendGeo = legendLayout(list, panelWidth, scale, measure);
    }
    const layout = computeLayout(w, h, o, legendGeo ? { width: legendGeo.width, height: legendGeo.height } : null);

    if (!o.frame && !legendGeo) return source;

    const out = doc.createElement('canvas');
    out.width = layout.width;
    out.height = layout.height;
    const ctx = out.getContext('2d');

    // Fondo.
    const bg = BACKGROUNDS.find((b) => b.id === o.background);
    if (o.frame && bg && bg.stops) {
      const grad = ctx.createLinearGradient(0, 0, out.width, out.height);
      grad.addColorStop(0, bg.stops[0]);
      grad.addColorStop(1, bg.stops[1]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, out.width, out.height);
    } else if (!o.frame) {
      ctx.fillStyle = o.legendTheme === 'dark' ? '#0f172a' : '#ffffff';
      ctx.fillRect(0, 0, out.width, out.height);
    }

    const radius = o.frame ? o.radius : 0;
    const drawCard = (box, fill) => {
      ctx.save();
      if (o.frame && o.shadow) {
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = Math.round(Math.max(12, layout.pad * 0.6));
        ctx.shadowOffsetY = Math.round(Math.max(4, layout.pad * 0.15));
      }
      roundRect(ctx, box.x, box.y, box.w, box.h, radius);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    };

    // Captura.
    drawCard(layout.image, '#000');
    ctx.save();
    roundRect(ctx, layout.image.x, layout.image.y, w, h, radius);
    ctx.clip();
    ctx.drawImage(source, layout.image.x, layout.image.y);
    ctx.restore();

    // Leyenda.
    if (legendGeo) {
      const dark = o.legendTheme === 'dark';
      const box = layout.legend;
      drawCard(box, dark ? '#111827' : '#ffffff');
      if (!o.frame) {
        ctx.strokeStyle = dark ? '#1f2937' : '#e5e7eb';
        ctx.lineWidth = 1;
        roundRect(ctx, box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1, radius);
        ctx.stroke();
      }
      ctx.textBaseline = 'top';
      legendGeo.rows.forEach((row) => {
        const cy = box.y + row.y + legendGeo.circle / 2;
        const cx = box.x + legendGeo.pad + legendGeo.circle / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, legendGeo.circle / 2, 0, Math.PI * 2);
        ctx.fillStyle = row.color || '#3b82f6';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${Math.round(legendGeo.circle * 0.55)}px ${family}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(row.number), cx, cy + 1);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = `500 ${Math.round(15 * scale)}px ${family}`;
        ctx.fillStyle = dark ? '#e5e7eb' : '#1f2937';
        const textTop = box.y + row.y + Math.max(0, (legendGeo.circle - legendGeo.lineH) / 2) + 2;
        row.lines.forEach((line, i) => ctx.fillText(line, box.x + legendGeo.textX, textTop + i * legendGeo.lineH));
      });
    }
    return out;
  }

  return { BACKGROUNDS, DEFAULTS, sanitize, wrapText, legendLayout, legendScale, computeLayout, compose };
});
