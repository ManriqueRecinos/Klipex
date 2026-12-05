const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../src/shared/multiline-text');

// Contexto 2D mínimo: 10 px por carácter.
const fakeCtx = () => {
  const drawn = [];
  return { drawn, measureText: (s) => ({ width: s.length * 10 }), fillText: (s, x, y) => drawn.push([s, x, y]) };
};

test('texto multilínea: medida por la línea más larga y alto por número de líneas', () => {
  const ctx = fakeCtx();
  assert.deepEqual(T.measure(ctx, 'hola\nmundo largo\n\nfin', 20), { w: 110, h: 20 * 1.2 * 4 });
  assert.deepEqual(T.measure(ctx, 'una', 10), { w: 30, h: 12 });
});

test('texto multilínea: cada línea se dibuja 1,2 × tamaño más abajo (párrafos incluidos)', () => {
  const ctx = fakeCtx();
  T.draw(ctx, 'a\n\nb', 5, 100, 10);
  assert.deepEqual(ctx.drawn, [['a', 5, 100], ['', 5, 112], ['b', 5, 124]]);
});
