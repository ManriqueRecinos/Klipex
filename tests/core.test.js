const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

test('package.json apunta al nuevo punto de entrada', () => {
  assert.equal(pkg.main, 'src/main/index.js');
  assert.ok(fs.existsSync(path.join(root, pkg.main)));
  assert.ok(fs.existsSync(path.join(root, 'src/preload/index.js')));
});

test('sintaxis válida en todos los módulos JS de src y scripts', () => {
  const files = [...walk(path.join(root, 'src')), ...walk(path.join(root, 'scripts'))]
    .filter((f) => f.endsWith('.js') && !f.includes(`${path.sep}vendor${path.sep}`));
  assert.ok(files.length > 30);
  for (const file of files) execFileSync(process.execPath, ['--check', file]);
});

test('theme.css define Arial como fuente global y scrollbar personalizado', () => {
  const css = fs.readFileSync(path.join(root, 'src/renderer/shared/theme.css'), 'utf8');
  assert.match(css, /--font-sans:\s*Arial/);
  assert.match(css, /::-webkit-scrollbar/);
});

test('no quedan restos del nombre antiguo ni de la URL antigua del repositorio', () => {
  const files = [
    'package.json', 'README.md', 'SECURITY.md', 'CONTRIBUTING.md', 'docs/index.html',
    ...walk(path.join(root, 'src')).map((f) => path.relative(root, f))
  ].filter((f) => /\.(js|json|html|md|css)$/.test(f) && !f.includes('vendor'));
  for (const rel of files) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.doesNotMatch(text, /ScreenShot/, rel);
    assert.doesNotMatch(text, /Klipex-Captura-edita-y-pega/, rel);
  }
});

test('docs/favicon.png existe (referenciado por la página de descargas)', () => {
  assert.ok(fs.existsSync(path.join(root, 'docs/favicon.png')));
});
