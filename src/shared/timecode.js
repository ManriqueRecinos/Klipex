'use strict';

/**
 * Tiempo exacto para el editor de video (lógica pura, con tests).
 *
 * - Todos los tiempos se guardan en segundos redondeados al milisegundo (evita la deriva de flotantes).
 * - Formatos: reloj "HH:MM:SS.mmm" y código de tiempo por fotogramas "HH:MM:SS:FF".
 * - parse() acepta lo que un usuario escribiría: "83.5", "1:23.450", "00:01:23.450", "00:01:23:12", "120f".
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KlipexTimecode = api;
})(typeof self !== 'undefined' ? self : this, () => {
  const EPS = 1e-6;
  const pad = (n, len = 2) => String(n).padStart(len, '0');

  const ms = (sec) => Math.round(sec * 1000) / 1000;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  /**
   * Índice del fotograma que se ve en el instante `sec`. Como los tiempos se guardan redondeados
   * al milisegundo, se tolera medio milisegundo: así frameToTime → toFrame es siempre exacto.
   */
  const toFrame = (sec, fps) => Math.floor(Math.max(0, sec) * fps + 0.0005 * fps + EPS);
  /** Inicio exacto de un fotograma. */
  const frameToTime = (frame, fps) => ms(Math.max(0, frame) / fps);
  /** Tiempo ajustado al borde de fotograma más cercano. */
  const snapToFrame = (sec, fps) => ms(Math.round(sec * fps) / fps);

  function formatClock(sec) {
    const total = Math.round(Math.max(0, sec) * 1000);
    const h = Math.floor(total / 3600000);
    const m = Math.floor(total / 60000) % 60;
    const s = Math.floor(total / 1000) % 60;
    return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(total % 1000, 3)}`;
  }

  function formatFrames(sec, fps) {
    const rate = Math.max(1, Math.round(fps));
    const frame = toFrame(sec, fps);
    const whole = Math.floor(frame / rate);
    return `${pad(Math.floor(whole / 3600))}:${pad(Math.floor(whole / 60) % 60)}:${pad(whole % 60)}:${pad(frame % rate)}`;
  }

  /** Etiqueta corta para la regla, adaptada al paso de las marcas. */
  function formatRuler(sec, stepSec, mode, fps) {
    if (mode === 'frames') {
      return stepSec < 1 ? `${Math.floor(sec)}s:${pad(toFrame(sec, fps) % Math.round(fps))}` : formatFrames(sec, fps).slice(3, 8);
    }
    const total = Math.round(sec * 1000);
    const m = Math.floor(total / 60000);
    const s = Math.floor(total / 1000) % 60;
    if (stepSec < 1) {
      const decimals = stepSec < 0.1 ? 3 : stepSec < 1 ? 2 : 0;
      return `${m}:${pad(s)}.${pad(total % 1000, 3).slice(0, decimals)}`;
    }
    return m >= 60 ? `${Math.floor(m / 60)}:${pad(m % 60)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  function format(sec, mode, fps) {
    return mode === 'frames' ? formatFrames(sec, fps) : formatClock(sec);
  }

  /** Convierte texto escrito por el usuario a segundos (o null si no es válido). */
  function parse(text, fps = 30) {
    const raw = String(text || '').trim().replace(',', '.');
    if (!raw) return null;
    let m = /^(\d+)\s*f$/i.exec(raw);
    if (m) return frameToTime(Number(m[1]), fps);
    if (/^\d+(\.\d+)?$/.test(raw)) return ms(Number(raw));
    const parts = raw.split(':');
    if (parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
    if (parts.length === 4) {
      const [h, mi, s, f] = parts.map(Number);
      if (mi >= 60 || s >= 60 || f >= Math.ceil(fps) || !Number.isInteger(f)) return null;
      return ms(h * 3600 + mi * 60 + s + f / fps);
    }
    if (parts.length === 3 || parts.length === 2) {
      const nums = parts.map(Number);
      const s = nums.pop();
      const mi = nums.pop();
      const h = nums.length ? nums.pop() : 0;
      if (s >= 60 || mi >= 60 || !Number.isInteger(mi) || !Number.isInteger(h)) return null;
      return ms(h * 3600 + mi * 60 + s);
    }
    return null;
  }

  /** Paso de marcas de la regla según el zoom (px por segundo): mayor con etiqueta y menor. */
  function rulerSteps(pxPerSec, fps = 30, minLabelPx = 90) {
    const frame = 1 / fps;
    const candidates = [frame, 2 * frame, 5 * frame, 10 * frame, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
    const major = candidates.find((c) => c * pxPerSec >= minLabelPx) || 3600;
    const divisions = major === 2 ? 4 : major === 15 || major === 30 ? 3 : 5;
    const minor = Math.max(frame, major / divisions);
    return { major, minor };
  }

  /**
   * Imán: devuelve el objetivo más cercano a `t` dentro del umbral (segundos) o el propio t.
   * `targets`: [{ time, kind }].
   */
  function snap(t, targets, threshold) {
    let best = null;
    targets.forEach((target) => {
      const d = Math.abs(target.time - t);
      if (d <= threshold && (!best || d < best.d)) best = { d, target };
    });
    return best ? { time: best.target.time, target: best.target } : { time: t, target: null };
  }

  /** Recorta un intervalo [start, end] a [0, duration] con una duración mínima. */
  function clampRange(start, end, duration, minLen) {
    let s = clamp(start, 0, duration);
    let e = clamp(end, 0, duration);
    if (e - s < minLen) {
      if (s + minLen <= duration) e = s + minLen;
      else { e = duration; s = Math.max(0, duration - minLen); }
    }
    return { start: ms(s), end: ms(e) };
  }

  return { ms, clamp, toFrame, frameToTime, snapToFrame, formatClock, formatFrames, formatRuler, format, parse, rulerSteps, snap, clampRange };
});
