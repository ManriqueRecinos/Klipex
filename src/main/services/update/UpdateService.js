'use strict';

const path = require('path');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const { UPDATE } = require('../../config/constants');
const { isNewer, compareSemver } = require('./semver');
const { sha256File } = require('./HttpsClient');
const { applyDelta, swapScript } = require('./DeltaPatch');

/**
 * Caso de uso "buscar e instalar actualización".
 *
 * Cadena de confianza: GitHub Release (API oficial) → latest.json firmado con
 * Ed25519 (clave pública embebida) → tamaño + SHA-256 del instalador →
 * re-hash justo antes de ejecutar → Authenticode si el manifiesto lo declara.
 * Cualquier fallo detiene la actualización (fail-closed).
 *
 * Emite 'state' con { phase, ... } para la vista (update.html).
 */
class UpdateService extends EventEmitter {
  constructor({ http, policy, verifier, installer, settings, fsImpl = require('fs'), currentVersion, updatesDir }) {
    super();
    Object.assign(this, { http, policy, verifier, installer, settings, fs: fsImpl, currentVersion, updatesDir });
    this.state = { phase: 'idle' };
    this.release = null;
    this.checking = false;
    this.busy = false;
    this.abort = null;
  }

  setState(state) {
    this.state = state;
    this.emit('state', state);
  }

  availableState() {
    const r = this.release;
    return { phase: 'available', next: r.version, notes: r.notes, canAutoInstall: r.canAutoInstall, mandatory: r.mandatory };
  }

  shouldAutoCheck(now = Date.now()) {
    const s = this.settings.get();
    if (!s.autoCheckUpdates) return false;
    const last = s.lastUpdateCheckAt ? Date.parse(s.lastUpdateCheckAt) : NaN;
    return Number.isNaN(last) || now - last >= UPDATE.autoCheckIntervalMs;
  }

  /**
   * Consulta la última release. Devuelve true si hay una versión nueva
   * (en ese caso el estado pasa a 'available').
   */
  async check({ manual = false } = {}) {
    if (this.checking || this.busy) return false;
    this.checking = true;
    if (manual) this.setState({ phase: 'checking' });
    try {
      const raw = await this.http.getBuffer(this.policy.apiLatest, {
        maxBytes: UPDATE.maxMetadataBytes,
        accept: 'application/vnd.github+json'
      });
      this.settings.update({ lastUpdateCheckAt: new Date().toISOString() });
      const release = JSON.parse(raw.toString('utf8'));
      const tag = String(release.tag_name || '');
      const remote = tag.replace(/^v/, '');
      if (!/^v\d+\.\d+\.\d+$/.test(tag) || !isNewer(remote, this.currentVersion)) {
        if (manual) this.setState({ phase: 'uptodate' });
        return false;
      }
      if (!manual && this.settings.get().skippedVersion === remote) return false;

      this.release = await this.describeRelease(release, remote);
      this.setState(this.availableState());
      return true;
    } catch (err) {
      if (manual) this.setState({ phase: 'error', message: err.message, retryAction: 'recheck' });
      else console.warn('[update] Comprobación automática fallida:', err.message);
      return false;
    } finally {
      this.checking = false;
    }
  }

  async describeRelease(release, remote) {
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const asset = (name) => assets.find((a) => a && a.name === name && this.policy.isReleaseAsset(a.browser_download_url));
    const installerAsset = asset(UPDATE.installerAssetName);
    const manifestAsset = asset(UPDATE.manifestAssetName);
    const signatureAsset = asset(UPDATE.signatureAssetName);
    const body = String(release.body || '').trim();
    const info = {
      version: remote,
      notes: body.length > UPDATE.maxNotesChars ? `${body.slice(0, UPDATE.maxNotesChars)}…` : body,
      htmlUrl: this.policy.releasePageOr(release.html_url),
      installerAsset,
      deltaAsset: asset(UPDATE.deltaAssetName),
      manifest: null,
      mandatory: false,
      canAutoInstall: false
    };
    const autoCapable = this.installer.canAutoInstall() && this.verifier.isConfigured();
    if (autoCapable && installerAsset && manifestAsset && signatureAsset) {
      try {
        const [manifestBytes, sigBytes] = await Promise.all([
          this.http.getBuffer(manifestAsset.browser_download_url, { maxBytes: 64 * 1024 }),
          this.http.getBuffer(signatureAsset.browser_download_url, { maxBytes: 1024 })
        ]);
        const manifest = this.verifier.verify(manifestBytes, sigBytes.toString('utf8'));
        if (manifest.version !== remote) throw new Error('La versión del manifiesto no coincide con la release.');
        if (compareSemver(manifest.version, this.currentVersion) <= 0) throw new Error('Downgrade bloqueado.');
        info.manifest = manifest;
        info.mandatory = Boolean(manifest.minimumVersion && compareSemver(this.currentVersion, manifest.minimumVersion) < 0);
        info.canAutoInstall = true;
      } catch (err) {
        console.warn('[update] Manifiesto rechazado:', err.message);
      }
    }
    return info;
  }

  prepareDir() {
    this.fs.mkdirSync(this.updatesDir, { recursive: true, mode: 0o700 });
    const stat = this.fs.lstatSync(this.updatesDir);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Directorio de actualizaciones inválido.');
    this.removeInstallers();
  }

  /**
   * Borra instaladores sobrantes de una actualización anterior. Nunca durante una descarga o
   * instalación en curso: en Windows, borrar el archivo que se está escribiendo lo hace
   * desaparecer al cerrarse y la verificación final fallaba con ENOENT.
   */
  cleanup() {
    if (this.busy) return false;
    this.removeInstallers();
    return true;
  }

  removeInstallers() {
    try {
      for (const entry of this.fs.readdirSync(this.updatesDir)) {
        if (/^Klipex-Setup-[\w.-]+\.exe$|^Klipex-Delta-[\w.-]+\.bin$|^delta-(staging|backup)$|^delta-swap\.ps1$/.test(entry)) {
          try {
            this.fs.rmSync(path.join(this.updatesDir, entry), { recursive: true, force: true });
          } catch (_err) {
            // Puede seguir en uso; se limpiará la próxima vez.
          }
        }
      }
    } catch (_err) {
      // ignore
    }
  }

  /** ¿Se puede actualizar por parche delta desde la versión instalada? */
  deltaUsable(r) {
    const d = r.manifest && r.manifest.delta;
    return Boolean(d && r.deltaAsset && d.from === this.currentVersion && this.installer.canDelta && this.installer.canDelta());
  }

  /**
   * Descarga el parche delta (firmado vía manifiesto), reconstruye los archivos nuevos en una
   * carpeta aparte verificando cada SHA-256 y lanza el script que los coloca al cerrarse Klipex.
   * Cualquier error aquí hace que install() vuelva al instalador completo.
   */
  async installDelta(r) {
    const d = r.manifest.delta;
    const patchPath = path.join(this.updatesDir, `Klipex-Delta-${r.version}-${crypto.randomBytes(6).toString('hex')}.bin`);
    const staging = path.join(this.updatesDir, 'delta-staging');
    this.abort = new AbortController();
    this.setState({ phase: 'downloading', received: 0, total: d.size, delta: true });
    const result = await this.http.download(r.deltaAsset.browser_download_url, patchPath, {
      expectedSize: d.size,
      signal: this.abort.signal,
      onProgress: (received, total) => this.setState({ phase: 'downloading', received, total, delta: true })
    });
    this.abort = null;
    this.setState({ phase: 'verifying' });
    if (result.size !== d.size || result.sha256 !== d.sha256) throw new Error('El parche delta no coincide con el manifiesto firmado.');
    const bytes = this.fs.readFileSync(patchPath);
    if (crypto.createHash('sha256').update(bytes).digest('hex') !== d.sha256) throw new Error('El parche delta cambió en disco.');
    this.fs.rmSync(staging, { recursive: true, force: true });
    const installDir = this.installer.installDir();
    const applied = await applyDelta(bytes, installDir, staging, { expectFrom: this.currentVersion, expectTo: r.version, fsImpl: this.fs });
    this.fs.unlinkSync(patchPath);
    const scriptPath = path.join(this.updatesDir, 'delta-swap.ps1');
    const script = swapScript({ pid: process.pid, stagingDir: staging, installDir, files: applied.files, removed: applied.removed, version: r.version });
    this.fs.writeFileSync(scriptPath, `\ufeff${script}`, 'utf8');
    this.setState({ phase: 'installing' });
    await this.installer.launchScript(scriptPath);
  }

  /** Descarga, verifica y lanza el instalador. Devuelve true si se lanzó. */
  async install(language) {
    const r = this.release;
    if (this.busy || !r || !r.canAutoInstall || !r.manifest) return false;
    this.busy = true;
    const { installer } = r.manifest;
    const target = path.join(this.updatesDir, `Klipex-Setup-${r.version}-${crypto.randomBytes(6).toString('hex')}.exe`);
    try {
      this.setState({ phase: 'preparing' });
      this.prepareDir();
      if (this.deltaUsable(r)) {
        try {
          await this.installDelta(r);
          return true;
        } catch (err) {
          if (err && err.name === 'AbortError') throw err;
          console.warn('[update] Parche delta descartado, se usa el instalador completo:', err.message);
          this.abort = null;
          this.removeInstallers();
        }
      }
      this.abort = new AbortController();
      this.setState({ phase: 'downloading', received: 0, total: installer.size });
      const result = await this.http.download(r.installerAsset.browser_download_url, target, {
        expectedSize: installer.size,
        signal: this.abort.signal,
        onProgress: (received, total) => this.setState({ phase: 'downloading', received, total })
      });
      this.abort = null;

      this.setState({ phase: 'verifying' });
      if (result.size !== installer.size) throw new Error('El tamaño del instalador no coincide con el manifiesto firmado.');
      if (result.sha256 !== installer.sha256) throw new Error('El SHA-256 del instalador no coincide con el manifiesto firmado.');
      if (r.manifest.authenticode) await this.installer.verifyAuthenticode(target);
      // Re-verificación inmediatamente antes de ejecutar (TOCTOU).
      if ((await sha256File(target, this.fs)) !== installer.sha256) throw new Error('El instalador cambió en disco tras verificarse.');

      this.setState({ phase: 'installing' });
      await this.installer.launch(target, language);
      return true;
    } catch (err) {
      this.abort = null;
      try {
        this.fs.unlinkSync(target);
      } catch (_e) {
        // No existía o ya se borró.
      }
      this.busy = false;
      if (err && err.name === 'AbortError') this.setState(this.availableState());
      else this.setState({ phase: 'error', message: err.message, retryAction: 'retry' });
      return false;
    }
  }

  cancel() {
    if (this.abort) this.abort.abort();
  }

  skip() {
    if (this.release) this.settings.update({ skippedVersion: this.release.version });
  }

  releasePage() {
    return this.release ? this.release.htmlUrl : this.policy.releasePageOr(null);
  }
}

module.exports = { UpdateService };
