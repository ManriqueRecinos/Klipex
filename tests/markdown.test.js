const test = require('node:test');
const assert = require('node:assert');
const md = require('../src/shared/markdown.js');

test('parse: encabezados, tablas, avisos y listas', () => {
  const b = md.parse('## Klipex `v1.0.1`\n\nTexto **fuerte**.\n\n| A | B |\n| :--- | :--- |\n| 1 | 2 |\n\n> [!NOTE]\n> Solo Windows.\n\n- uno\n- dos');
  assert.deepStrictEqual(b.map((x) => x.type), ['h', 'p', 'table', 'quote', 'ul']);
  assert.deepStrictEqual(b[2].rows, [['1', '2']]);
  assert.strictEqual(b[3].kind, 'note');
  assert.deepStrictEqual(b[4].items, ['uno', 'dos']);
});

test('inline: negrita, código y enlaces', () => {
  assert.deepStrictEqual(md.inline('a **b** `c` [d](https://x)').map((p) => p.type), ['text', 'strong', 'text', 'code', 'text', 'link']);
});

test('el HTML de las notas se trata como texto', () => {
  const b = md.parse('<img src=x onerror=alert(1)>');
  assert.deepStrictEqual(md.inline(b[0].text), [{ type: 'text', text: '<img src=x onerror=alert(1)>' }]);
});
