const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { compareSemver, isNewer } = require('../src/main/services/update/semver');
const { UrlPolicy } = require('../src/main/services/update/UrlPolicy');
const { ManifestVerifier } = require('../src/main/services/update/ManifestVerifier');
const { UpdateService } = require('../src/main/services/update/UpdateService');
const { SettingsStore } = require('../src/main/models/SettingsStore');
const PUBLIC_KEY = require('../src/main/services/update/publicKey');

const root = path.resolve(__dirname, '..');
const policy = new UrlPolicy({ owner: 'ManriqueRecinos', name: 'Klipex' });
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const PUB = publicKey.export({ type: 'spki', format: 'pem' });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'klipex-upd-'));

function manifestFor(version, installer, extra = {}) {
  return Buffer.from(JSON.stringify({
    schema: 1, version, minimumVersion: null, releaseDate: '2026-01-01T00:00:00Z', notesUrl: 'x', signed: false,
    installer: { name: 'Klipex-Setup.exe', size: installer.length, sha256: crypto.createHash('sha256').update(installer).digest('hex') },
    ...extra
  }));
}
const sign = (bytes, key = privateKey) => crypto.sign(null, bytes, key).toString('base64');

test('semver', () => {
  assert.equal(compareSemver('1.0.10', '1.0.9'), 1);
  assert.equal(compareSemver('v1.2.3', '1.2.3'), 0);
  assert.equal(isNewer('1.0.0', '1.0.1'), false);
  assert.equal(isNewer('garbage', '1.0.0'), false);
});

test('la clave pública embebida es Ed25519 válida', () => {
  assert.equal(crypto.createPublicKey(PUBLIC_KEY).asymmetricKeyType, 'ed25519');
});

test('UrlPolicy solo permite el repositorio oficial y los CDN de GitHub en redirecciones', () => {
  assert.equal(policy.apiLatest, 'https://api.github.com/repos/ManriqueRecinos/Klipex/releases/latest');
  policy.check('https://github.com/ManriqueRecinos/Klipex/releases/download/v1.0.0/latest.json');
  policy.check('https://release-assets.githubusercontent.com/x', { redirect: true });
  assert.throws(() => policy.check('https://release-assets.githubusercontent.com/x'));
  assert.throws(() => policy.check('http://github.com/ManriqueRecinos/Klipex/releases/download/v1/x'));
  assert.throws(() => policy.check('https://github.com/Other/Klipex/releases/download/v1/x'));
  assert.throws(() => policy.check('https://user:pw@github.com/ManriqueRecinos/Klipex/releases/download/v1/x'));
  assert.throws(() => policy.check('https://evil.com/', { redirect: true }));
});

test('ManifestVerifier acepta firma válida y rechaza manipulaciones', () => {
  const verifier = new ManifestVerifier({ publicKeyPem: PUB, installerName: 'Klipex-Setup.exe' });
  const bytes = manifestFor('1.0.1', Buffer.from('installer'));
  assert.equal(verifier.verify(bytes, sign(bytes)).version, '1.0.1');
  const tampered = Buffer.from(bytes.toString().replace('1.0.1', '9.9.9'));
  assert.throws(() => verifier.verify(tampered, sign(bytes)), /NO es válida/);
  const other = crypto.generateKeyPairSync('ed25519').privateKey;
  assert.throws(() => verifier.verify(bytes, sign(bytes, other)), /NO es válida/);
  assert.throws(() => verifier.verify(bytes, 'abc'), /formato/);
  const bad = manifestFor('1.0.1', Buffer.from('i'), { schema: 2 });
  assert.throws(() => verifier.verify(bad, sign(bad)), /esquema/);
});

test('sin clave pública el verificador falla cerrado', () => {
  const verifier = new ManifestVerifier({ publicKeyPem: null, installerName: 'Klipex-Setup.exe' });
  assert.equal(verifier.isConfigured(), false);
  assert.throws(() => verifier.verify(Buffer.from('{}'), 'x'), /deshabilitada/);
});

/** Servicio con HTTP falso que sirve una release y sus assets. */
function makeService({ remote = '1.0.1', current = '1.0.0', installer = Buffer.from('REAL-INSTALLER'), served = installer, manifest, sig, canAuto = true } = {}) {
  const dir = tmp();
  const settings = new SettingsStore({ filePath: path.join(dir, 'settings.json') });
  settings.load();
  const m = manifest || manifestFor(remote, installer);
  const dl = (name) => `https://github.com/ManriqueRecinos/Klipex/releases/download/v${remote}/${name}`;
  const release = {
    tag_name: `v${remote}`, body: 'notas', html_url: `https://github.com/ManriqueRecinos/Klipex/releases/tag/v${remote}`,
    assets: ['Klipex-Setup.exe', 'latest.json', 'latest.json.sig'].map((name) => ({ name, browser_download_url: dl(name) }))
  };
  const files = { [dl('latest.json')]: m, [dl('latest.json.sig')]: Buffer.from(sig || sign(m)) };
  const launched = [];
  const http = {
    getBuffer: async (url) => (url === policy.apiLatest ? Buffer.from(JSON.stringify(release)) : files[url]),
    download: async (_url, dest, { expectedSize }) => {
      if (served.length > expectedSize) throw new Error('El instalador es más grande que lo declarado');
      fs.writeFileSync(dest, served, { flag: 'wx' });
      return { size: served.length, sha256: crypto.createHash('sha256').update(served).digest('hex') };
    }
  };
  const service = new UpdateService({
    http, policy, settings, currentVersion: current, updatesDir: path.join(dir, 'updates'),
    verifier: new ManifestVerifier({ publicKeyPem: PUB, installerName: 'Klipex-Setup.exe' }),
    installer: { canAutoInstall: () => canAuto, verifyAuthenticode: async () => {}, launch: async (p) => launched.push(p) }
  });
  const states = [];
  service.on('state', (s) => states.push(s.phase));
  return { service, launched, states };
}

test('flujo completo: manifiesto firmado → descarga → verificación → instalación', async () => {
  const { service, launched, states } = makeService();
  assert.equal(await service.check({ manual: true }), true);
  assert.equal(service.state.canAutoInstall, true);
  assert.equal(await service.install('es'), true);
  assert.equal(launched.length, 1);
  assert.deepEqual(states.slice(-4), ['preparing', 'downloading', 'verifying', 'installing']);
});

test('instalador manipulado (hash distinto) se rechaza y se borra', async () => {
  const installer = Buffer.from('REAL-INSTALLER');
  const { service, launched } = makeService({ installer, served: Buffer.from('EVIL-INSTALLER') });
  await service.check({ manual: true });
  assert.equal(await service.install('es'), false);
  assert.equal(service.state.phase, 'error');
  assert.match(service.state.message, /SHA-256/);
  assert.equal(launched.length, 0);
  assert.deepEqual(fs.readdirSync(service.updatesDir), []);
});

test('firma inválida: la actualización automática queda deshabilitada (solo manual)', async () => {
  const { service } = makeService({ sig: 'A'.repeat(86) + '==' });
  await service.check({ manual: true });
  assert.equal(service.state.phase, 'available');
  assert.equal(service.state.canAutoInstall, false);
  assert.equal(await service.install('es'), false);
});

test('downgrade y misma versión: no se ofrece actualización', async () => {
  const { service } = makeService({ remote: '1.0.0', current: '1.0.1' });
  assert.equal(await service.check({ manual: true }), false);
  assert.equal(service.state.phase, 'uptodate');
});

test('manifiesto de otra versión que la release se rechaza', async () => {
  const installer = Buffer.from('X');
  const { service } = makeService({ manifest: manifestFor('1.0.5', installer), installer });
  await service.check({ manual: true });
  assert.equal(service.state.canAutoInstall, false);
});

test('versión portable / sin instalador: solo descarga manual', async () => {
  const { service } = makeService({ canAuto: false });
  await service.check({ manual: true });
  assert.equal(service.state.canAutoInstall, false);
});

test('scripts/sign-manifest.js produce un manifiesto verificable', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'Klipex-Setup.exe'), 'installer-bytes');
  execFileSync(process.execPath, [path.join(root, 'scripts/sign-manifest.js'), dir, '2.0.0'], {
    env: { ...process.env, UPDATE_SIGNING_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }) },
    stdio: 'pipe'
  });
  const verifier = new ManifestVerifier({ publicKeyPem: PUB, installerName: 'Klipex-Setup.exe' });
  const m = verifier.verify(fs.readFileSync(path.join(dir, 'latest.json')), fs.readFileSync(path.join(dir, 'latest.json.sig'), 'utf8'));
  assert.equal(m.version, '2.0.0');
  assert.equal(m.installer.size, 'installer-bytes'.length);
});

test('la limpieza programada no borra el instalador mientras se descarga (bug ENOENT de 1.0.0)', async () => {
  const { service, launched } = makeService();
  await service.check({ manual: true });
  const realDownload = service.http.download;
  service.http.download = async (url, dest, opts) => {
    const res = await realDownload(url, dest, opts);
    assert.equal(service.cleanup(), false); // el temporizador de arranque llega en plena descarga
    return res;
  };
  assert.equal(await service.install('es'), true);
  assert.equal(launched.length, 1);
  assert.ok(fs.existsSync(launched[0]));
});

test('la limpieza sí borra instaladores sobrantes cuando no hay actualización en curso', () => {
  const { service } = makeService();
  fs.mkdirSync(service.updatesDir, { recursive: true });
  fs.writeFileSync(path.join(service.updatesDir, 'Klipex-Setup-1.0.0-abc123.exe'), 'x');
  assert.equal(service.cleanup(), true);
  assert.deepEqual(fs.readdirSync(service.updatesDir), []);
});
