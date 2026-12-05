const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeOcrOutput } = require('../src/main/services/ocrResult');
const sel = require('../src/renderer/shared/ocr-selection');

const RAW = JSON.stringify({
  lines: [
    { t: 'Hola mundo', w: [{ t: 'Hola', x: 10, y: 10, w: 40, h: 12 }, { t: 'mundo', x: 60, y: 10, w: 50, h: 12 }] },
    { t: 'Segunda', w: { t: 'Segunda', x: 10, y: 40, w: 70, h: 12 } }
  ]
});

test('normalizeOcrOutput acepta objetos sueltos de PowerShell y descarta vacíos', () => {
  const out = normalizeOcrOutput(RAW);
  assert.equal(out.lines.length, 2);
  assert.equal(out.lines[1].words.length, 1);
  assert.equal(out.text, 'Hola mundo\nSegunda');
  assert.deepEqual(normalizeOcrOutput('').lines, []);
  assert.deepEqual(normalizeOcrOutput({ lines: { t: 'X', w: [] } }).text, 'X');
});

test('selección: rectángulo, línea y texto en orden de lectura', () => {
  const { lines } = normalizeOcrOutput(RAW);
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
