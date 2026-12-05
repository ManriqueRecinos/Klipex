const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { resolveInside, isInside, createAppPaths } = require('../src/main/config/paths');

const base = path.resolve('/tmp/klipex-base');

test('resolveInside acepta rutas dentro del directorio', () => {
  assert.equal(resolveInside(base, 'a.png'), path.join(base, 'a.png'));
  assert.equal(resolveInside(base, 'sub/b.png'), path.join(base, 'sub', 'b.png'));
});

test('resolveInside rechaza escapes y valores inválidos', () => {
  for (const bad of ['../x', '..', '', '.', 'a/../../x', path.resolve('/etc/passwd'), 'a\0b', null, 42]) {
    assert.throws(() => resolveInside(base, bad), undefined, String(bad));
  }
});

test('isInside', () => {
  assert.equal(isInside(base, path.join(base, 'x')), true);
  assert.equal(isInside(base, base), false);
  assert.equal(isInside(base, path.join(base, '..', 'y')), false);
});

test('el catálogo de vistas solo resuelve dentro de src/renderer', () => {
  const paths = createAppPaths({ srcDir: path.resolve('/app/src'), userDataDir: path.resolve('/data') });
  assert.equal(paths.view('editor'), path.resolve('/app/src/renderer/editor/index.html'));
  assert.throws(() => paths.view('../../etc'));
  assert.equal(paths.preload, path.resolve('/app/src/preload/index.js'));
});
