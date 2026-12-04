const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');

test('archivos principales de la app existen', () => {
  const required = [
    'src/main.js',
    'src/preload.js',
    'src/theme.css',
    'src/settings.html',
    'src/queue.html',
    'src/video-editor.html',
    'src/video-editor.js'
  ];
  for (const rel of required) {
    assert.equal(fs.existsSync(path.join(root, rel)), true, `Falta ${rel}`);
  }
});

test('sintaxis válida en todos los módulos JS', () => {
  const scripts = ['src/main.js', 'src/preload.js', 'src/updater.js', 'src/editor.js', 'src/video-editor.js'];
  for (const rel of scripts) {
    execFileSync(process.execPath, ['--check', path.join(root, rel)]);
  }
});

test('theme.css define Arial como fuente global y scrollbar personalizado', () => {
  const css = fs.readFileSync(path.join(root, 'src/theme.css'), 'utf8');
  assert.match(css, /--font-sans:\s*Arial/);
  assert.match(css, /::-webkit-scrollbar/);
});
