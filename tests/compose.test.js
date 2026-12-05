const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/renderer/shared/image-compose');

const measure = (t) => t.length * 10; // 10 px por carácter

test('compose.sanitize: valores fuera de rango o desconocidos vuelven a algo válido', () => {
  const o = C.sanitize({ padding: 999, radius: -5, background: 'nope', legendPosition: 'x', legendTheme: 'dark', frame: 1 });
  assert.equal(o.padding, 30);
  assert.equal(o.radius, 0);
  assert.equal(o.background, C.DEFAULTS.background);
  assert.equal(o.legendPosition, 'right');
  assert.equal(o.legendTheme, 'dark');
  assert.equal(o.frame, true);
  assert.deepEqual(C.sanitize(null), { ...C.DEFAULTS });
});

test('compose.wrapText: ajusta por palabras, respeta saltos y corta palabras larguísimas', () => {
  assert.deepEqual(C.wrapText('uno dos tres', 70, measure), ['uno dos', 'tres']);
  assert.deepEqual(C.wrapText('a\n\nb', 100, measure), ['a', '', 'b']);
  assert.deepEqual(C.wrapText('abcdefghij', 40, measure), ['abcd', 'efgh', 'ij']);
  assert.deepEqual(C.wrapText('', 100, measure), ['']);
});

test('compose.computeLayout: marco y leyenda a la derecha o abajo', () => {
  const plain = C.computeLayout(1000, 500, { frame: false }, null);
  assert.deepEqual([plain.width, plain.height, plain.pad], [1000, 500, 0]);

  const framed = C.computeLayout(1000, 500, { frame: true, padding: 10 }, null);
  assert.equal(framed.pad, 50);
  assert.deepEqual([framed.width, framed.height], [1100, 600]);
  assert.deepEqual(framed.image, { x: 50, y: 50, w: 1000, h: 500 });

  const right = C.computeLayout(1000, 500, { frame: true, padding: 10, legendPosition: 'right' }, { width: 300, height: 800 });
  assert.equal(right.legend.x, 50 + 1000 + 30);
  assert.equal(right.width, 1100 + 30 + 300);
  assert.equal(right.height, 100 + 800); // la leyenda alta estira el lienzo

  const bottom = C.computeLayout(1000, 500, { frame: false, legendPosition: 'bottom' }, { width: 1000, height: 120 });
  assert.deepEqual(bottom.legend, { x: 0, y: 516, w: 1000, h: 120 });
  assert.equal(bottom.height, 500 + 16 + 120);
});

test('compose.legendLayout: una fila por paso y alturas según líneas', () => {
  const g = C.legendLayout([
    { number: 1, color: '#f00', label: 'corto' },
    { number: 2, color: '#0f0', label: 'un texto bastante más largo que no cabe en una línea' }
  ], 300, 1, measure);
  assert.equal(g.rows.length, 2);
  assert.equal(g.rows[0].lines.length, 1);
  assert.ok(g.rows[1].lines.length > 1);
  assert.ok(g.rows[1].y > g.rows[0].y);
  assert.equal(g.height, g.rows[1].y + g.rows[1].height + g.pad);
  assert.equal(C.legendLayout([], 300, 1, measure).height, 0);
});
