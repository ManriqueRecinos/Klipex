const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rendererDir = path.resolve(__dirname, '..', 'src', 'renderer');
const views = fs.readdirSync(rendererDir).filter((d) => d !== 'shared' && fs.existsSync(path.join(rendererDir, d, 'index.html')));

test('cada vista tiene CSP estricta y sin scripts inline', () => {
  assert.ok(views.length >= 13, `vistas: ${views.join(', ')}`);
  for (const view of views) {
    const html = fs.readFileSync(path.join(rendererDir, view, 'index.html'), 'utf8');
    const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html);
    assert.ok(csp, `${view} sin CSP`);
    assert.match(csp[1], /default-src 'none'/, view);
    assert.match(csp[1], /script-src 'self';/, view);
    assert.doesNotMatch(csp[1], /script-src[^;]*unsafe-inline/, view);
    assert.doesNotMatch(csp[1], /media-src[^;]*file:/, view);
    assert.doesNotMatch(html, /<script>(?!<\/script>)/, `${view} tiene <script> inline`);
    assert.doesNotMatch(html, /\son[a-z]+="/, `${view} tiene manejadores inline`);
  }
});

test('las rutas locales de cada vista existen', () => {
  for (const view of views) {
    const html = fs.readFileSync(path.join(rendererDir, view, 'index.html'), 'utf8');
    for (const m of html.matchAll(/(?:src|href)="(\.{1,2}\/[^"]+)"/g)) {
      const target = path.resolve(rendererDir, view, m[1]);
      assert.ok(fs.existsSync(target), `${view}: falta ${m[1]}`);
    }
  }
});

test('las vistas de video usan ids opacos, no rutas file://', () => {
  for (const view of ['video-preview', 'video-editor']) {
    const js = fs.readFileSync(path.join(rendererDir, view, `${view}.js`), 'utf8');
    assert.doesNotMatch(js, /file:\/\//, view);
    assert.match(js, /videoUrl\(videoId\)/, view);
  }
});
