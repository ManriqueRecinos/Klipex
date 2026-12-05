const test = require('node:test');
const assert = require('node:assert/strict');
const sel = require('../src/renderer/shared/ocr-selection');

// Salida ya normalizada (la normalización del OCR vive en src-tauri/src/native.rs).
const RAW = {
  lines: [
    { text: 'Hola mundo', words: [{ text: 'Hola', x: 10, y: 10, w: 40, h: 12 }, { text: 'mundo', x: 60, y: 10, w: 50, h: 12 }] },
    { text: 'Segunda', words: [{ text: 'Segunda', x: 10, y: 40, w: 70, h: 12 }] }
  ]
};

test('selección: rectángulo, línea y texto en orden de lectura', () => {
  const { lines } = RAW;
  const words = sel.buildWords(lines, 200, 100, 2); // imagen ampliada x2
  assert.equal(words.length, 3);
  assert.ok(Math.abs(words[0].x - 0.025) < 1e-9);
  const onlySecondWord = sel.wordsInRect(words, sel.rectFromPoints({ x: 0.14, y: 0 }, { x: 0.3, y: 0.2 }));
  assert.deepEqual(onlySecondWord, ['0:1']);
  assert.equal(sel.selectionText(words, ['1:0', '0:1', '0:0']), 'Hola mundo\nSegunda');
  assert.equal(sel.selectionText(words, ['0:1']), 'mundo');
  assert.deepEqual(sel.lineIds(words, 0), ['0:0', '0:1']);
});

test('upscaleFactor amplía capturas pequeñas sin superar el máximo del motor', () => {
  assert.equal(sel.upscaleFactor(3000, 1000), 1);
  assert.equal(sel.upscaleFactor(600, 200), 3);
  assert.ok(sel.upscaleFactor(1000, 8000) <= 9000 / 8000);
  assert.equal(sel.upscaleFactor(0, 0), 1);
});
