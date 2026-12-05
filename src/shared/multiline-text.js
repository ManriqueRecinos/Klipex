/**
 * Texto multilínea para las anotaciones del editor y del recorte.
 *  - Enter: confirma el texto.
 *  - Ctrl+Enter o Shift+Enter: salto de línea (Enter en blanco seguido = párrafo).
 *  - Esc: cancela.
 * La primera línea se dibuja en `y` (línea base) y cada siguiente 1,2 × tamaño más abajo.
 */
(function (root) {
  const LINE_HEIGHT = 1.2;

  const lines = (text) => String(text || '').split('\n');

  /** Ancho y alto del bloque de texto con la fuente ya puesta en `ctx`. */
  function measure(ctx, text, fontSize) {
    const rows = lines(text);
    const w = Math.max(...rows.map((r) => ctx.measureText(r).width), 0);
    return { w, h: fontSize * LINE_HEIGHT * rows.length };
  }

  /** Dibuja cada línea con la fuente y el color ya puestos en `ctx`. */
  function draw(ctx, text, x, y, fontSize) {
    lines(text).forEach((row, i) => ctx.fillText(row, x, y + i * fontSize * LINE_HEIGHT));
  }

  /** Ajusta el textarea a su contenido (filas y ancho). */
  function autosize(el) {
    const rows = lines(el.value);
    el.rows = Math.max(1, rows.length);
    el.style.width = 'auto';
    el.style.width = `${Math.max(el.scrollWidth + 4, 150)}px`;
  }

  /** Conecta el textarea: `onCommit(texto)` con Enter y `onCancel()` con Esc. */
  function bind(el, onCommit, onCancel) {
    el.addEventListener('input', () => autosize(el));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.shiftKey)) {
        e.preventDefault();
        el.setRangeText('\n', el.selectionStart, el.selectionEnd, 'end');
        autosize(el);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        // Quita espacios al final de cada línea y líneas vacías al principio y al final;
        // las líneas vacías intermedias (párrafos) se conservan.
        const text = el.value.replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '');
        onCommit(text.trim() ? text : '');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    });
  }

  /** Muestra el textarea en (left, top) con `value` y lo enfoca. */
  function open(el, left, top, color, value) {
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.color = color;
    el.value = value || '';
    autosize(el);
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }

  const api = { LINE_HEIGHT, lines, measure, draw, autosize, bind, open };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KlipexText = api;
})(typeof window !== 'undefined' ? window : globalThis);
