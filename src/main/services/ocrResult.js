'use strict';

/**
 * Normaliza la salida JSON del script de OCR de Windows a:
 * { lines: [{ text, words: [{ text, x, y, w, h }] }], text }
 * Función pura (probada en tests/ocr.test.js).
 */
function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === null || value === undefined ? [] : [value];
}

function finite(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
}

function normalizeOcrOutput(raw) {
  const parsed = typeof raw === 'string' ? JSON.parse(raw.trim() || '{}') : raw || {};
  const lines = toArray(parsed.lines)
    .map((line) => {
      const words = toArray(line && line.w)
        .map((w) => ({
          text: String((w && w.t) || '').trim(),
          x: finite(w && w.x),
          y: finite(w && w.y),
          w: Math.max(0, finite(w && w.w)),
          h: Math.max(0, finite(w && w.h))
        }))
        .filter((w) => w.text.length > 0);
      const text = String((line && line.t) || words.map((w) => w.text).join(' ')).trim();
      return { text, words };
    })
    .filter((line) => line.text.length > 0);
  return { lines, text: lines.map((l) => l.text).join('\n') };
}

module.exports = { normalizeOcrOutput };
