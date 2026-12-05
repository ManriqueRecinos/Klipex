const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { SEND, INVOKE, EVENTS } = require('../src/main/ipc/channels');
const { validators: v } = require('../src/main/ipc/validators');
const { IpcRouter } = require('../src/main/ipc/IpcRouter');

const preload = fs.readFileSync(path.resolve(__dirname, '../src/preload/index.js'), 'utf8');

test('contrato IPC: el preload usa exactamente los canales declarados', () => {
  const declared = new Set([...Object.values(SEND), ...Object.values(INVOKE), ...Object.values(EVENTS)]);
  const used = new Set([...preload.matchAll(/(?:send|invoke|listen|ipcRenderer\.(?:send|invoke))\('([^']+)'/g)].map((m) => m[1]));
  for (const ch of used) assert.ok(declared.has(ch), `canal no declarado en channels.js: ${ch}`);
  for (const ch of declared) assert.ok(used.has(ch), `canal sin uso en preload: ${ch}`);
});

test('validadores', () => {
  assert.equal(v.pngDataUrl(`data:image/png;base64,${'A'.repeat(40)}==`), true);
  assert.equal(v.pngDataUrl('data:image/png;base64,<script>'), false);
  assert.equal(v.pngDataUrl('data:text/html;base64,AAAA'), false);
  assert.equal(v.queueId('1700000000000-ab12cd34'), true);
  assert.equal(v.queueId('../x'), false);
  assert.equal(v.videoId('klipex-2026-01-01T10-00-00-abc123.webm'), true);
  assert.equal(v.videoId('C:\\Windows\\win.ini'), false);
  assert.equal(v.videoId('klipex-../../x.webm'), false);
  assert.equal(v.region({ x: 1, y: 2, w: 3, h: 4 }), true);
  assert.equal(v.region({ x: 1, y: 2, w: 0, h: 4 }), false);
  assert.equal(v.updateAction('install'), true);
  assert.equal(v.updateAction('rm'), false);
  assert.equal(v.settingsTab(undefined), true);
  assert.equal(v.settingsTab('hack'), false);
});

function fakeRouter() {
  const handlers = {};
  const ipcMain = { on: (ch, fn) => (handlers[ch] = fn), handle: (ch, fn) => (handlers[ch] = fn) };
  const rendererDir = path.resolve('/app/src/renderer');
  const windows = { nameOf: (wc) => wc.name };
  return { router: new IpcRouter({ ipcMain, rendererDir, windows }), handlers, base: pathToFileURL(rendererDir).href };
}
const evt = (url, name = 'editor', parent = null) => ({ sender: { name }, senderFrame: { url, parent } });

test('IpcRouter descarta remitentes externos, iframes, ventanas no permitidas y argumentos inválidos', async () => {
  const { router, handlers, base } = fakeRouter();
  const calls = [];
  router.handle('x', [v.queueId], (_e, id) => calls.push(id) && { ok: true }, { from: ['editor'] });
  const ok = await handlers.x(evt(`${base}/editor/index.html`), 'abc-1');
  assert.deepEqual(ok, { ok: true });
  assert.equal((await handlers.x(evt('https://evil.example/'), 'abc-1')).ok, false);
  assert.equal((await handlers.x(evt(`${base}/editor/index.html`, 'editor', {}), 'abc-1')).ok, false);
  assert.equal((await handlers.x(evt(`${base}/settings/index.html`, 'settings'), 'abc-1')).ok, false);
  assert.equal((await handlers.x(evt(`${base}/editor/index.html`), '../x')).ok, false);
  assert.equal((await handlers.x(evt(`${base}/editor/index.html`), 'abc-1', 'extra')).ok, false);
  assert.equal((await handlers.x(evt(`${base}-evil/editor/index.html`), 'abc-1')).ok, false);
  assert.deepEqual(calls, ['abc-1']);
});
