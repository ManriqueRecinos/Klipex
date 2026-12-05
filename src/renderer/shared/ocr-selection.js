'use strict';

/**
 * Lógica pura del selector OCR (sin DOM). Coordenadas normalizadas 0..1 respecto
 * a la imagen analizada. Se usa en el navegador (window.KlipexOcrSelection) y en
 * los tests de Node (module.exports).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KlipexOcrSelection = api;
})(typeof self !== 'undefined' ? self : this, () => {
  const MAX_OCR_DIMENSION = 9000;
  const TARGET_MIN_WIDTH = 1800;

  /** Factor de ampliación para mejorar el OCR en capturas pequeñas (texto de pantalla). */
  function upscaleFactor(width, height) {
    if (!(width > 0 && height > 0)) return 1;
    const wanted = Math.min(3, Math.max(1, TARGET_MIN_WIDTH / width));
    const cap = MAX_OCR_DIMENSION / Math.max(width, height);
    return Math.max(1, Math.min(wanted, cap));
  }

  /** Convierte las líneas del OCR (px de la imagen ampliada) a palabras normalizadas. */
  function buildWords(lines, width, height, scale = 1) {
    const words = [];
    (Array.isArray(lines) ? lines : []).forEach((line, lineIndex) => {
      (line && Array.isArray(line.words) ? line.words : []).forEach((w, wordIndex) => {
        if (!w || !w.text) return;
        words.push({
          id: `${lineIndex}:${wordIndex}`,
          line: lineIndex,
          index: wordIndex,
          text: String(w.text),
          x: w.x / scale / width,
          y: w.y / scale / height,
          w: w.w / scale / width,
          h: w.h / scale / height
        });
      });
    });
    return words;
  }

  function rectFromPoints(a, b) {
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
  }

  /** Palabras cuya caja se solapa con el rectángulo (al menos 30% del área de la palabra). */
  function wordsInRect(words, rect) {
    return words.filter((w) => {
      const ix = Math.max(0, Math.min(w.x + w.w, rect.x + rect.w) - Math.max(w.x, rect.x));
      const iy = Math.max(0, Math.min(w.y + w.h, rect.y + rect.h) - Math.max(w.y, rect.y));
      const area = w.w * w.h;
      return area > 0 ? (ix * iy) / area >= 0.3 : false;
    }).map((w) => w.id);
  }

  function lineIds(words, lineIndex) {
    return words.filter((w) => w.line === lineIndex).map((w) => w.id);
  }

  /** Texto seleccionado respetando el orden de lectura: palabras por espacios, líneas por saltos. */
  function selectionText(words, selectedIds) {
    const selected = new Set(selectedIds);
    const byLine = new Map();
    words
      .filter((w) => selected.has(w.id))
      .sort((a, b) => a.line - b.line || a.index - b.index)
      .forEach((w) => {
        if (!byLine.has(w.line)) byLine.set(w.line, []);
        byLine.get(w.line).push(w.text);
      });
    return Array.from(byLine.values()).map((parts) => parts.join(' ')).join('\n');
  }

  return { upscaleFactor, buildWords, rectFromPoints, wordsInRect, lineIds, selectionText };
});
