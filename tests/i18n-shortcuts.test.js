const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const S = require('../src/renderer/shared/shortcuts');
const T = require('../src/renderer/shared/timecode');
const { createTranslator, CATALOGS } = require('../src/main/i18n');
const { validators: v } = require('../src/main/ipc/validators');
const { BugReportService, SUPPORT_EMAIL } = require('../src/main/services/BugReportService');

const RENDERER = path.join(__dirname, '..', 'src', 'renderer');
const PNG = `data:image/png;base64,${Buffer.from('fake-png-bytes-for-test').toString('base64')}`;

function walk(dir, ext, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      if (name !== 'vendor' && name !== 'locales') walk(full, ext, out);
    } else if (full.endsWith(ext)) out.push(full);
  }
  return out;
}

// ---------------------------------------------------------------- traducciones
test('los cuatro idiomas tienen exactamente las mismas claves y del mismo tipo', () => {
  const base = Object.keys(CATALOGS.es).sort();
  for (const lang of ['en', 'pt', 'de']) {
    assert.deepEqual(Object.keys(CATALOGS[lang]).sort(), base, `claves distintas en ${lang}`);
    for (const key of base) {
      const a = CATALOGS.es[key];
      const b = CATALOGS[lang][key];
      assert.equal(typeof a, typeof b, `${lang}:${key}`);
      if (typeof a === 'object') assert.deepEqual(Object.keys(b).sort(), Object.keys(a).sort(), `${lang}:${key} plural`);
      else assert.ok(String(b).trim().length > 0, `${lang}:${key} vacío`);
    }
  }
});

test('los marcadores {param} coinciden entre idiomas', () => {
  const params = (value) => JSON.stringify(value).match(/\{\w+\}/g)?.sort().join() || '';
  for (const key of Object.keys(CATALOGS.es)) {
    for (const lang of ['en', 'pt', 'de']) assert.equal(params(CATALOGS[lang][key]), params(CATALOGS.es[key]), `${lang}:${key}`);
  }
});

test('toda clave data-i18n de las vistas existe en el catálogo', () => {
  const missing = [];
  for (const file of walk(RENDERER, '.html')) {
    const html = fs.readFileSync(file, 'utf8');
    for (const m of html.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)) {
      if (!(m[1] in CATALOGS.es)) missing.push(`${path.relative(RENDERER, file)}: ${m[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('las claves usadas con t(...) en el código existen', () => {
  const missing = [];
  const files = [...walk(RENDERER, '.js'), ...walk(path.join(__dirname, '..', 'src', 'main'), '.js')];
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z]+\.[a-z0-9_]+)'/g)) {
      if (!(m[1] in CATALOGS.es)) missing.push(`${path.basename(file)}: ${m[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('ninguna vista carga el antiguo traductor por texto', () => {
  for (const file of walk(RENDERER, '.html')) {
    assert.ok(!fs.readFileSync(file, 'utf8').includes('app-i18n.js'), file);
  }
});

test('el traductor interpola, pluraliza y cae al español', () => {
  let lang = 'en';
  const t = createTranslator(() => lang);
  assert.equal(t('queue.count', { count: 1 }), '1 capture');
  assert.equal(t('queue.count', { count: 3 }), '3 captures');
  assert.equal(t('tray.record_region', { shortcut: 'Ctrl+Alt+R' }), 'Record region (Ctrl+Alt+R)');
  lang = 'xx';
  assert.equal(t('common.save'), 'Guardar');
  assert.equal(t('clave.inexistente'), 'clave.inexistente');
});

// ---------------------------------------------------------------- atajos
test('normalize y format de atajos', () => {
  assert.equal(S.normalize('shift+ctrl+s'), 'CommandOrControl+Shift+S');
  assert.equal(S.format('CommandOrControl+Shift+S', 'win32'), 'Ctrl + Shift + S');
  assert.equal(S.format('CommandOrControl+Shift+S', 'darwin'), '⌘ ⇧ S');
});

test('validate rechaza atajos globales peligrosos y acepta los buenos', () => {
  assert.equal(S.validate('CommandOrControl+Shift+S', 'global'), null);
  assert.equal(S.validate('Alt+S', 'global'), null);
  assert.equal(S.validate('F8', 'global'), null);
  assert.equal(S.validate('S', 'global'), 'shortcuts.error_needs_modifier');
  assert.equal(S.validate('CommandOrControl+C', 'global'), 'shortcuts.error_system_reserved');
  assert.equal(S.validate('F10', 'global'), 'shortcuts.error_recording_reserved');
  assert.equal(S.validate('Shift+A', 'global'), 'shortcuts.error_shift_only');
  assert.equal(S.validate('Alt+LeftClick', 'global'), 'shortcuts.error_mouse_not_global');
  assert.equal(S.validate('CommandOrControl+', 'global'), 'shortcuts.error_no_key');
  assert.equal(S.validate('V', 'tool'), null);
  assert.equal(S.validate('Alt+V', 'tool'), 'shortcuts.error_tool_single_key');
  assert.equal(S.validate('Z', 'tool'), 'shortcuts.error_reserved');
  assert.equal(S.validate('LeftClick', 'queue'), 'shortcuts.error_needs_modifier');
  assert.equal(S.validate('Shift+LeftClick', 'queue'), null);
});

test('findConflicts detecta repetidos aunque estén escritos distinto', () => {
  const c = S.findConflicts({ a: 'Ctrl+Shift+S', b: 'shift+CommandOrControl+s', c: 'Alt+S' });
  assert.deepEqual(c, { a: 'b', b: 'a' });
});

test('fromKeyboardEvent usa el código físico de la tecla', () => {
  assert.equal(S.fromKeyboardEvent({ code: 'KeyS', ctrlKey: true, shiftKey: true }), 'CommandOrControl+Shift+S');
  assert.equal(S.fromKeyboardEvent({ code: 'ShiftLeft', shiftKey: true }), null);
  assert.equal(S.fromKeyboardEvent({ code: 'F7' }), 'F7');
});

// ---------------------------------------------------------------- tiempo exacto
test('formato y lectura de código de tiempo', () => {
  assert.equal(T.formatClock(83.4567), '00:01:23.457');
  assert.equal(T.formatClock(3725.001), '01:02:05.001');
  assert.equal(T.formatFrames(83.5, 30), '00:01:23:15');
  assert.equal(T.parse('83.45'), 83.45);
  assert.equal(T.parse('1:23,5'), 83.5);
  assert.equal(T.parse('01:02:05.001'), 3725.001);
  assert.equal(T.parse('00:01:23:15', 30), 83.5);
  assert.equal(T.parse('90f', 30), 3);
  assert.equal(T.parse('1:75'), null);
  assert.equal(T.parse('00:00:01:40', 30), null);
  assert.equal(T.parse('abc'), null);
});

test('fotogramas exactos sin deriva de coma flotante', () => {
  assert.equal(T.toFrame(T.frameToTime(1799, 30), 30), 1799);
  for (let f = 0; f < 3000; f += 7) assert.equal(T.toFrame(T.frameToTime(f, 60), 60), f);
  assert.equal(T.snapToFrame(1.016, 30), 1.0);
  assert.equal(T.snapToFrame(1.02, 30), 1.033);
});

test('regla adaptativa e imán', () => {
  assert.deepEqual(T.rulerSteps(100, 30), { major: 1, minor: 0.2 });
  assert.equal(T.rulerSteps(2, 30).major, 60);
  assert.ok(T.rulerSteps(3000, 30).major < 0.1);
  const s = T.snap(4.97, [{ time: 5 }, { time: 10 }], 0.05);
  assert.equal(s.time, 5);
  assert.equal(T.snap(4.8, [{ time: 5 }], 0.05).target, null);
  assert.deepEqual(T.clampRange(9.9, 9.95, 10, 0.5), { start: 9.5, end: 10 });
});

// ---------------------------------------------------------------- reporte de bugs
test('validador del reporte de bugs', () => {
  const ok = { title: 'Falla', description: 'Se cierra', steps: '', contact: 'persona@example.com', images: [PNG], includeSystemInfo: true };
  assert.equal(v.bugReport(ok), true);
  assert.equal(v.bugReport({ ...ok, contact: 'sara.sosa@example.com' }), true);
  assert.equal(v.bugReport({ ...ok, contact: '' }), true);
  assert.equal(v.bugReport({ ...ok, contact: 'no es correo' }), false);
  assert.equal(v.bugReport({ ...ok, title: '   ' }), false);
  assert.equal(v.bugReport({ ...ok, images: new Array(6).fill(PNG) }), false);
  assert.equal(v.bugReport({ ...ok, images: ['data:text/html;base64,AAAA'] }), false);
  assert.equal(v.bugReport(null), false);
});

test('mailto del reporte va al correo de soporte, codificado y acotado', () => {
  const report = { title: 'Título & raro?', description: 'x'.repeat(5000), steps: '1. abrir', contact: '', images: [PNG, PNG] };
  const url = BugReportService.mailtoUrl(report, 'Klipex 1.0.1', 'C:/carpeta');
  assert.ok(url.startsWith(`mailto:${SUPPORT_EMAIL}?subject=`));
  assert.ok(url.includes(encodeURIComponent('Título & raro?')));
  assert.ok(!url.includes('&raro'));
  assert.ok(decodeURIComponent(url.split('&body=')[1]).length < 2200);
  const md = BugReportService.markdown({ ...report, description: 'Desc' }, 'Klipex 1.0.1');
  assert.match(md, /captura-2\.png/);
});

test('BugReportService escribe el informe y las capturas y abre el correo', async () => {
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'klipex-bug-'));
  const opened = [];
  const svc = new BugReportService({
    shell: { openExternal: async (u) => opened.push(u), openPath: async (p) => opened.push(p) },
    reportsDir: dir,
    appVersion: '1.0.1'
  });
  const res = await svc.submit({ title: 'T', description: 'D', steps: '', contact: '', images: [PNG], includeSystemInfo: true });
  assert.equal(res.ok, true);
  assert.ok(fs.existsSync(path.join(res.folder, 'reporte.md')));
  assert.ok(fs.existsSync(path.join(res.folder, 'captura-1.png')));
  assert.ok(opened[0].startsWith('mailto:'));
  assert.equal(opened[1], res.folder);
});
