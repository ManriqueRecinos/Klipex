const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { createDelta, applyDelta, swapScript, safeRelative } = require('../src/main/services/update/DeltaPatch');
const { ManifestVerifier } = require('../src/main/services/update/ManifestVerifier');
const { UpdateService } = require('../src/main/services/update/UpdateService');
const { UrlPolicy } = require('../src/main/services/update/UrlPolicy');
const { SettingsStore } = require('../src/main/models/SettingsStore');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'klipex-delta-'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const BS = 64 * 1024;

/** Árbol "instalado" y árbol "nuevo": exe grande con un cambio de pocos bytes, asar nuevo, archivo borrado. */
function trees() {
  const oldDir = tmp();
  const newDir = tmp();
  const exe = crypto.randomBytes(BS * 20 + 123);
  const exe2 = Buffer.from(exe);
  exe2.write('NEW-ASAR-HASH', BS * 7 + 10);
  const write = (dir, rel, data) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), data);
  };
  write(oldDir, 'Klipex.exe', exe);
  write(newDir, 'Klipex.exe', exe2);
  write(oldDir, 'resources/app.asar', Buffer.from('asar v1'));
  write(newDir, 'resources/app.asar', Buffer.from('asar v2 con más cosas'));
  write(oldDir, 'locales/es.pak', Buffer.from('igual'));
  write(newDir, 'locales/es.pak', Buffer.from('igual'));
  write(oldDir, 'locales/fr.pak', Buffer.from('se borra'));
  write(newDir, 'nuevo/archivo.txt', Buffer.from('hola'));
  return { oldDir, newDir, exe2 };
}

test('delta: reconstruye exactamente los archivos nuevos y apenas envía datos', async () => {
  const { oldDir, newDir, exe2 } = trees();
  const { buffer, stats } = createDelta(oldDir, newDir, { from: '1.0.0', to: '1.0.1' });
  assert.equal(stats.changed, 3); // exe, asar, archivo nuevo (es.pak igual no viaja)
  assert.equal(stats.removed, 1);
  assert.ok(buffer.length < BS * 2, `parche demasiado grande: ${buffer.length}`);
  const staging = tmp();
  const res = await applyDelta(buffer, oldDir, staging, { expectFrom: '1.0.0', expectTo: '1.0.1' });
  assert.deepEqual(res.removed, ['locales/fr.pak']);
  assert.deepEqual(res.files.sort(), ['Klipex.exe', 'nuevo/archivo.txt', 'resources/app.asar']);
  assert.equal(sha(fs.readFileSync(path.join(staging, 'Klipex.exe'))), sha(exe2));
  assert.equal(fs.readFileSync(path.join(staging, 'resources/app.asar'), 'utf8'), 'asar v2 con más cosas');
  // La instalación original no se toca.
  assert.equal(fs.readFileSync(path.join(oldDir, 'resources/app.asar'), 'utf8'), 'asar v1');
});

test('delta: rechaza instalación distinta, versión equivocada y rutas peligrosas', async () => {
  const { oldDir, newDir } = trees();
  const { buffer } = createDelta(oldDir, newDir, { from: '1.0.0', to: '1.0.1' });
  await assert.rejects(applyDelta(buffer, oldDir, tmp(), { expectFrom: '0.9.0' }), /versión instalada/);
  fs.appendFileSync(path.join(oldDir, 'Klipex.exe'), 'x');
  await assert.rejects(applyDelta(buffer, oldDir, tmp(), { expectFrom: '1.0.0' }), /no coincide/);

  const header = Buffer.from(JSON.stringify({ format: 1, from: '1.0.0', to: '1.0.1', blockSize: BS, removed: ['../../evil'], files: [] }));
  const len = Buffer.alloc(4);
  len.writeUInt32BE(header.length);
  await assert.rejects(applyDelta(zlib.gzipSync(Buffer.concat([len, header])), oldDir, tmp()), /Ruta no permitida/);
  assert.equal(safeRelative('a/b.txt'), true);
  ['../x', 'a/../b', '/abs', 'C:/x', 'a\\b', ''].forEach((p) => assert.equal(safeRelative(p), false, p));
});

test('swapScript: espera al proceso, hace copia de seguridad, revierte y relanza', () => {
  const s = swapScript({ pid: 42, stagingDir: "C:\\u\\it's", installDir: 'C:\\Klipex', files: ['resources/app.asar'], removed: ['locales/fr.pak'], version: '1.0.1' });
  assert.match(s, /Wait-Process -Id \$pidToWait/);
  assert.match(s, /'C:\\u\\it''s'/); // comillas escapadas
  assert.match(s, /'resources\\app.asar'/);
  assert.match(s, /DisplayVersion -Value '1.0.1'/);
  assert.match(s, /catch \{/);
  assert.match(s, /Start-Process/);
});

// ------------------------------------------------------------------ servicio
const policy = new UrlPolicy({ owner: 'ManriqueRecinos', name: 'Klipex' });
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const PUB = publicKey.export({ type: 'spki', format: 'pem' });

function deltaService({ corruptInstall = false, canDelta = true } = {}) {
  const { oldDir, newDir } = trees();
  const { buffer: delta } = createDelta(oldDir, newDir, { from: '1.0.0', to: '1.0.1' });
  // La instalación del usuario difiere de la que se usó para generar el parche.
  if (corruptInstall) fs.appendFileSync(path.join(oldDir, 'resources/app.asar'), '!');
  const installer = Buffer.from('FULL-INSTALLER');
  const manifest = Buffer.from(JSON.stringify({
    schema: 1, version: '1.0.1', minimumVersion: null, signed: false,
    installer: { name: 'Klipex-Setup.exe', size: installer.length, sha256: sha(installer) },
    delta: { from: '1.0.0', name: 'Klipex-Delta.bin', size: delta.length, sha256: sha(delta) }
  }));
  const dl = (name) => `https://github.com/ManriqueRecinos/Klipex/releases/download/v1.0.1/${name}`;
  const release = {
    tag_name: 'v1.0.1', body: '', html_url: 'https://github.com/ManriqueRecinos/Klipex/releases/tag/v1.0.1',
    assets: ['Klipex-Setup.exe', 'Klipex-Delta.bin', 'latest.json', 'latest.json.sig'].map((name) => ({ name, browser_download_url: dl(name) }))
  };
  const blobs = {
    [dl('latest.json')]: manifest,
    [dl('latest.json.sig')]: Buffer.from(crypto.sign(null, manifest, privateKey).toString('base64')),
    [dl('Klipex-Setup.exe')]: installer,
    [dl('Klipex-Delta.bin')]: delta
  };
  const downloads = [];
  const http = {
    getBuffer: async (url) => (url === policy.apiLatest ? Buffer.from(JSON.stringify(release)) : blobs[url]),
    download: async (url, dest) => {
      downloads.push(path.basename(url));
      fs.writeFileSync(dest, blobs[url], { flag: 'wx' });
      return { size: blobs[url].length, sha256: sha(blobs[url]) };
    }
  };
  const dir = tmp();
  const settings = new SettingsStore({ filePath: path.join(dir, 'settings.json') });
  settings.load();
  const scripts = [];
  const launched = [];
  const service = new UpdateService({
    http, policy, settings, currentVersion: '1.0.0', updatesDir: path.join(dir, 'updates'),
    verifier: new ManifestVerifier({ publicKeyPem: PUB, installerName: 'Klipex-Setup.exe' }),
    installer: {
      canAutoInstall: () => true, canDelta: () => canDelta, installDir: () => oldDir, verifyAuthenticode: async () => {},
      launch: async (p) => launched.push(p), launchScript: async (p) => scripts.push(fs.readFileSync(p, 'utf8'))
    }
  });
  return { service, downloads, scripts, launched };
}

test('actualizador: usa el parche delta firmado cuando la instalación coincide', async () => {
  const { service, downloads, scripts, launched } = deltaService();
  assert.equal(await service.check({ manual: true }), true);
  assert.equal(await service.install('es'), true);
  assert.deepEqual(downloads, ['Klipex-Delta.bin']);
  assert.equal(launched.length, 0);
  assert.equal(scripts.length, 1);
  assert.match(scripts[0], /resources\\app\.asar/);
  assert.ok(fs.existsSync(path.join(service.updatesDir, 'delta-staging', 'resources', 'app.asar')));
});

test('actualizador: si el delta no encaja vuelve al instalador completo', async () => {
  const { service, downloads, scripts, launched } = deltaService({ corruptInstall: true });
  await service.check({ manual: true });
  assert.equal(await service.install('es'), true);
  assert.deepEqual(downloads, ['Klipex-Delta.bin', 'Klipex-Setup.exe']);
  assert.equal(scripts.length, 0);
  assert.equal(launched.length, 1);
  assert.equal(fs.existsSync(path.join(service.updatesDir, 'delta-staging')), false);
});

test('actualizador: sin permiso de escritura en la instalación ni se intenta el delta', async () => {
  const { service, downloads, launched } = deltaService({ canDelta: false });
  await service.check({ manual: true });
  assert.equal(await service.install('es'), true);
  assert.deepEqual(downloads, ['Klipex-Setup.exe']);
  assert.equal(launched.length, 1);
});

test('manifiesto: un campo delta malformado se rechaza', () => {
  const v = new ManifestVerifier({ publicKeyPem: PUB, installerName: 'Klipex-Setup.exe' });
  const base = { schema: 1, version: '1.0.1', installer: { name: 'Klipex-Setup.exe', size: 1, sha256: 'a'.repeat(64) } };
  assert.equal(v.validate(base).delta, null);
  assert.equal(v.validate({ ...base, delta: { from: '1.0.0', name: 'Klipex-Delta.bin', size: 5, sha256: 'b'.repeat(64) } }).delta.from, '1.0.0');
  assert.throws(() => v.validate({ ...base, delta: { from: '1.0.0', name: '../x.bin', size: 5, sha256: 'b'.repeat(64) } }), /delta/);
});
