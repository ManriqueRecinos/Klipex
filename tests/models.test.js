const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { sanitizeSettings, toPublicSettings } = require('../src/main/models/settingsSchema');
const { SettingsStore } = require('../src/main/models/SettingsStore');
const { CaptureQueue } = require('../src/main/models/CaptureQueue');
const { QueueRepository } = require('../src/main/models/QueueRepository');
const { DEFAULT_SETTINGS } = require('../src/main/config/constants');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'klipex-test-'));
const PNG = `data:image/png;base64,${Buffer.from('fake-png').toString('base64')}`;

test('sanitizeSettings devuelve los valores por defecto ante basura', () => {
  const s = sanitizeSettings({ language: 'xx', captureShortcut: 'Alt+S; rm -rf', customColors: [{ hex: 'red' }], videoSettings: { fps: 999 } });
  assert.equal(s.language, 'es');
  assert.equal(s.captureShortcut, DEFAULT_SETTINGS.captureShortcut);
  assert.deepEqual(s.customColors, DEFAULT_SETTINGS.customColors.map((c) => ({ ...c })));
  assert.equal(s.videoSettings.fps, 30);
  assert.equal(s.autoCheckUpdates, false);
});

test('sanitizeSettings conserva valores válidos', () => {
  const s = sanitizeSettings({ language: 'de', captureShortcut: 'CommandOrControl+Alt+X', customColors: [{ hex: '#ABCDEF', name: 'X' }], autoCheckUpdates: true, skippedVersion: '1.2.3' });
  assert.equal(s.language, 'de');
  assert.equal(s.captureShortcut, 'CommandOrControl+Alt+X');
  assert.deepEqual(s.customColors, [{ hex: '#abcdef', name: 'X' }]);
  assert.equal(s.autoCheckUpdates, true);
  assert.equal(s.skippedVersion, '1.2.3');
});

test('toPublicSettings expone la preferencia de actualización pero no el estado interno', () => {
  const pub = toPublicSettings(sanitizeSettings({}));
  assert.equal(pub.autoCheckUpdates, false);
  assert.equal('lastUpdateCheckAt' in pub, false);
  assert.equal(pub.language, 'es');
});

test('SettingsStore: ajustes de app y de actualización conviven en settings.json', () => {
  const dir = tmp();
  const file = path.join(dir, 'settings.json');
  const store = new SettingsStore({ filePath: file });
  store.load();
  store.update({ language: 'en' });
  store.update({ autoCheckUpdates: true });
  const again = new SettingsStore({ filePath: file });
  const loaded = again.load();
  assert.equal(loaded.language, 'en');
  assert.equal(loaded.autoCheckUpdates, true);
});

test('SettingsStore ignora archivos corruptos', () => {
  const dir = tmp();
  const file = path.join(dir, 'settings.json');
  fs.writeFileSync(file, '{not json');
  assert.equal(new SettingsStore({ filePath: file }).load().language, 'es');
});

test('CaptureQueue limita el tamaño y emite cambios', () => {
  const q = new CaptureQueue({ maxItems: 3 });
  let changes = 0;
  q.on('change', () => changes++);
  for (let i = 0; i < 5; i++) q.add(PNG);
  assert.equal(q.list().length, 3);
  assert.equal(changes, 5);
  const id = q.latest().id;
  assert.ok(CaptureQueue.isValidId(id));
  assert.equal(q.remove(id), true);
  assert.equal(q.find(id), null);
});

test('QueueRepository persiste, recarga y limpia huérfanos; rechaza ids maliciosos', async () => {
  const dir = tmp();
  const repo = new QueueRepository({ dir });
  const q = new CaptureQueue({ repository: repo });
  const a = q.add(PNG);
  const b = q.add(PNG);
  await repo.save(q.list());
  assert.ok(fs.existsSync(path.join(dir, `${a.id}.png`)));
  q.remove(a.id);
  await repo.save(q.list());
  assert.equal(fs.existsSync(path.join(dir, `${a.id}.png`)), false);
  const loaded = new QueueRepository({ dir }).load();
  assert.deepEqual(loaded.map((i) => i.id), [b.id]);
  fs.writeFileSync(path.join(dir, 'queue.json'), JSON.stringify([{ id: '../../evil' }]));
  assert.deepEqual(new QueueRepository({ dir }).load(), []);
  assert.throws(() => repo.fileFor('../x'));
});
