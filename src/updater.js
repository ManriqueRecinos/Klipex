const { app, dialog, shell } = require('electron');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const GITHUB_API_URL = 'https://api.github.com/repos/ManriqueRecinos/Klipex-Captura-edita-y-pega./releases/latest';
const GITHUB_RELEASE_DL_PREFIX = 'https://github.com/ManriqueRecinos/Klipex-Captura-edita-y-pega./releases/download/';
const GITHUB_RELEASES_HTML_PREFIX = 'https://github.com/ManriqueRecinos/Klipex-Captura-edita-y-pega./releases/';

const ALLOWED_REDIRECT_CDN_HOSTS = new Set([
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com'
]);

const AUTO_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;
const MAX_METADATA_BYTES = 1024 * 1024; // 1 MB máx para JSON y SHA256SUMS.txt
const MAX_INSTALLER_BYTES = 250 * 1024 * 1024; // 250 MB máx para instalador

let isChecking = false;

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadSettings() {
  // Por privacidad y seguridad: desactivado por defecto (0 conexiones sin acción del usuario)
  const defaults = {
    autoCheckUpdates: false,
    skippedVersion: null,
    lastUpdateCheckAt: null
  };
  try {
    const filePath = getSettingsPath();
    if (!fs.existsSync(filePath)) return defaults;
    const stat = fs.lstatSync(filePath);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 65536) {
      return defaults;
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return {
      autoCheckUpdates: typeof raw.autoCheckUpdates === 'boolean' ? raw.autoCheckUpdates : false,
      skippedVersion: typeof raw.skippedVersion === 'string' && /^\d+\.\d+\.\d+$/.test(raw.skippedVersion)
        ? raw.skippedVersion
        : null,
      lastUpdateCheckAt: typeof raw.lastUpdateCheckAt === 'string' ? raw.lastUpdateCheckAt : null
    };
  } catch (_err) {
    return defaults;
  }
}

function updateSettings(partial) {
  const current = loadSettings();
  const next = { ...current, ...partial };
  try {
    const filePath = getSettingsPath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
  } catch (err) {
    console.error('Failed to persist settings.json:', err.message);
  }
  return next;
}

function parseSemver(versionStr) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(versionStr || '').trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function isNewerSemver(remoteVer, currentVer) {
  const r = parseSemver(remoteVer);
  const c = parseSemver(currentVer);
  if (!r || !c) return false;
  for (let i = 0; i < 3; i++) {
    if (r[i] > c[i]) return true;
    if (r[i] < c[i]) return false;
  }
  return false;
}

function validateRequestUrl(rawUrl, isRedirect = false) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error(`Protocolo no seguro bloqueado: ${parsed.protocol}`);
  }
  if (!isRedirect) {
    const isApi = rawUrl === GITHUB_API_URL;
    const isRepoReleaseAsset = rawUrl.startsWith(GITHUB_RELEASE_DL_PREFIX);
    if (!isApi && !isRepoReleaseAsset) {
      throw new Error('URL de origen fuera del repositorio oficial bloqueada.');
    }
    return parsed;
  }

  // En redirección 302 de GitHub solo se permite el mismo prefijo del repo o los 2 hosts CDN oficiales de Releases
  const isSameRepoAsset = rawUrl.startsWith(GITHUB_RELEASE_DL_PREFIX);
  const isOfficialCdn = ALLOWED_REDIRECT_CDN_HOSTS.has(parsed.hostname);
  if (!isSameRepoAsset && !isOfficialCdn) {
    throw new Error(`Redirección hacia host no autorizado bloqueada: ${parsed.hostname}`);
  }
  return parsed;
}

function httpsGetBuffer(urlStr, maxBytes = MAX_METADATA_BYTES, redirectDepth = 0) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = validateRequestUrl(urlStr, redirectDepth > 0);
    } catch (err) {
      return reject(err);
    }

    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': `Klipex/${app.getVersion()}`,
          Accept: 'application/vnd.github+json'
        },
        timeout: 15000
      },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (redirectDepth >= 4) {
            return reject(new Error('Demasiadas redirecciones HTTP'));
          }
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          return resolve(httpsGetBuffer(nextUrl, maxBytes, redirectDepth + 1));
        }

        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Respuesta HTTP ${res.statusCode}`));
        }

        const chunks = [];
        let total = 0;
        res.on('data', (chunk) => {
          total += chunk.length;
          if (total > maxBytes) {
            req.destroy(new Error('Tamaño máximo de respuesta excedido'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve(Buffer.concat(chunks)));
      }
    );

    req.on('timeout', () => req.destroy(new Error('Tiempo de espera agotado')));
    req.on('error', reject);
  });
}

function httpsDownloadExclusive(urlStr, destPath, maxBytes = MAX_INSTALLER_BYTES, redirectDepth = 0) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = validateRequestUrl(urlStr, redirectDepth > 0);
    } catch (err) {
      return reject(err);
    }

    const req = https.get(
      parsed,
      {
        headers: { 'User-Agent': `Klipex/${app.getVersion()}` },
        timeout: 60000
      },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (redirectDepth >= 4) {
            return reject(new Error('Demasiadas redirecciones durante la descarga'));
          }
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          return resolve(httpsDownloadExclusive(nextUrl, destPath, maxBytes, redirectDepth + 1));
        }

        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Error HTTP ${res.statusCode} al descargar instalador`));
        }

        // Flag 'wx': falla si el archivo o un symlink ya existe (evita ataques TOCTOU / symlink)
        const fileStream = fs.createWriteStream(destPath, { flags: 'wx', mode: 0o600 });
        const hash = crypto.createHash('sha256');
        let total = 0;

        res.on('data', (chunk) => {
          total += chunk.length;
          if (total > maxBytes) {
            req.destroy(new Error('El instalador excede el límite máximo permitido'));
            return;
          }
          hash.update(chunk);
        });

        res.pipe(fileStream);

        fileStream.on('finish', () => {
          fileStream.close(() => resolve(hash.digest('hex').toLowerCase()));
        });

        fileStream.on('error', (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );

    req.on('timeout', () => req.destroy(new Error('Tiempo de espera agotado durante la descarga')));
    req.on('error', (err) => {
      fs.unlink(destPath, () => {});
      reject(err);
    });
  });
}

function extractExpectedSha256(sumsText, assetName) {
  const lines = String(sumsText || '').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = /^([a-f0-9]{64})\s+\*?([A-Za-z0-9._-]+)$/i.exec(trimmed);
    if (match && match[2] === assetName) {
      return match[1].toLowerCase();
    }
  }
  return null;
}

function preparePrivateUpdatesDir() {
  const updatesDir = path.join(app.getPath('userData'), 'updates');
  fs.mkdirSync(updatesDir, { recursive: true, mode: 0o700 });
  const stat = fs.lstatSync(updatesDir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error('Directorio de actualizaciones inválido o manipulado.');
  }
  // Limpiar descargas previas antiguas
  for (const entry of fs.readdirSync(updatesDir)) {
    if ((entry.startsWith('Klipex-Setup-') || entry.startsWith('ScreenShot-Setup-')) && entry.endsWith('.exe')) {
      try {
        fs.unlinkSync(path.join(updatesDir, entry));
      } catch (_e) {
        // ignore
      }
    }
  }
  return updatesDir;
}

async function downloadVerifyAndPromptWindowsUpdate(installerAsset, sumsAsset, remoteVersion) {
  const sumsBuffer = await httpsGetBuffer(sumsAsset.browser_download_url, MAX_METADATA_BYTES);
  const expectedSha256 = extractExpectedSha256(sumsBuffer.toString('utf8'), 'Klipex-Setup.exe');

  if (!expectedSha256 || !/^[a-f0-9]{64}$/i.test(expectedSha256)) {
    throw new Error('No se encontró un hash SHA-256 válido para Klipex-Setup.exe en SHA256SUMS.txt.');
  }

  const updatesDir = preparePrivateUpdatesDir();
  const safeVersion = remoteVersion.replace(/[^0-9.]/g, '');
  const randomNonce = crypto.randomBytes(6).toString('hex');
  const installerPath = path.join(updatesDir, `Klipex-Setup-${safeVersion}-${randomNonce}.exe`);

  const actualSha256 = await httpsDownloadExclusive(installerAsset.browser_download_url, installerPath);

  if (actualSha256 !== expectedSha256) {
    try {
      fs.unlinkSync(installerPath);
    } catch (_e) {
      // ignore
    }
    throw new Error(
      `Verificación criptográfica SHA-256 FALLIDA. El archivo fue eliminado por seguridad.\nEsperado: ${expectedSha256}\nCalculado: ${actualSha256}`
    );
  }

  // Nunca ejecutar en modo silencioso (/SILENT): exigir confirmación explícita mostrando el hash verificado
  const { response } = await dialog.showMessageBox({
    type: 'info',
    title: 'Instalador descargado y verificado (SHA-256 OK)',
    message: `Klipex v${safeVersion} se descargó y superó la verificación SHA-256.`,
    detail: `SHA-256 verificado:\n${actualSha256}\n\nUbicación:\n${installerPath}\n\nAl continuar se abrirá el asistente interactivo de instalación para que revises y confirmes cada paso.`,
    buttons: ['Abrir asistente de instalación', 'Mostrar archivo en carpeta', 'Cancelar'],
    defaultId: 0,
    cancelId: 2
  });

  if (response === 0) {
    const child = spawn(installerPath, [], {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();
    app.quit();
  } else if (response === 1) {
    shell.showItemInFolder(installerPath);
  }
}

async function checkForUpdates({ manual = false } = {}) {
  if (isChecking) return;

  const settings = loadSettings();
  if (!manual) {
    if (!settings.autoCheckUpdates) return;
    if (settings.lastUpdateCheckAt) {
      const elapsed = Date.now() - new Date(settings.lastUpdateCheckAt).getTime();
      if (!Number.isNaN(elapsed) && elapsed < AUTO_CHECK_INTERVAL_MS) {
        return;
      }
    }
  }

  isChecking = true;
  try {
    const rawJson = await httpsGetBuffer(GITHUB_API_URL, MAX_METADATA_BYTES);
    const release = JSON.parse(rawJson.toString('utf8'));
    updateSettings({ lastUpdateCheckAt: new Date().toISOString() });

    const tagName = String(release.tag_name || '').trim();
    if (!/^v?\d+\.\d+\.\d+$/.test(tagName)) {
      if (manual) {
        await dialog.showMessageBox({
          type: 'info',
          title: 'Actualizaciones de Klipex',
          message: `Ya tienes la versión más reciente (v${app.getVersion()}).`
        });
      }
      return;
    }

    const remoteVersion = tagName.replace(/^v/, '');
    const currentVersion = app.getVersion();

    if (!isNewerSemver(remoteVersion, currentVersion)) {
      if (manual) {
        await dialog.showMessageBox({
          type: 'info',
          title: 'Sin actualizaciones pendientes',
          message: `Klipex v${currentVersion} está actualizado.`,
          detail: 'Ya cuentas con la última versión oficial publicada en GitHub Releases.'
        });
      }
      return;
    }

    if (!manual && settings.skippedVersion === remoteVersion) {
      return;
    }

    const assets = Array.isArray(release.assets) ? release.assets : [];
    const winInstallerAsset = assets.find(
      (a) => a.name === 'Klipex-Setup.exe' && String(a.browser_download_url || '').startsWith(GITHUB_RELEASE_DL_PREFIX)
    );
    const sumsAsset = assets.find(
      (a) => a.name === 'SHA256SUMS.txt' && String(a.browser_download_url || '').startsWith(GITHUB_RELEASE_DL_PREFIX)
    );

    const canDownloadWin =
      process.platform === 'win32' &&
      app.isPackaged &&
      !process.env.PORTABLE_EXECUTABLE_DIR &&
      Boolean(winInstallerAsset && sumsAsset);

    const rawNotes = String(release.body || '').trim();
    const cleanNotes = rawNotes.length > 650 ? `${rawNotes.slice(0, 650)}...` : rawNotes;
    const htmlUrl = typeof release.html_url === 'string' && release.html_url.startsWith(GITHUB_RELEASES_HTML_PREFIX)
      ? release.html_url
      : 'https://github.com/ManriqueRecinos/ScreenShot/releases/latest';

    if (canDownloadWin) {
      const { response } = await dialog.showMessageBox({
        type: 'info',
        title: `Actualización disponible — v${remoteVersion}`,
        message: `Hay una nueva versión oficial de Klipex disponible (v${remoteVersion}).`,
        detail: `Versión actual: v${currentVersion}\nSe descargará por HTTPS y se validará su firma criptográfica SHA-256 antes de abrir el instalador.\n\n${cleanNotes}`,
        buttons: ['Descargar y verificar SHA-256', 'Ver en GitHub', 'Omitir esta versión', 'Más tarde'],
        defaultId: 0,
        cancelId: 3
      });

      if (response === 0) {
        await downloadVerifyAndPromptWindowsUpdate(winInstallerAsset, sumsAsset, remoteVersion);
      } else if (response === 1) {
        shell.openExternal(htmlUrl);
      } else if (response === 2) {
        updateSettings({ skippedVersion: remoteVersion });
      }
    } else {
      const { response } = await dialog.showMessageBox({
        type: 'info',
        title: `Actualización disponible — v${remoteVersion}`,
        message: `Klipex v${remoteVersion} está disponible en GitHub Releases.`,
        detail: `Versión actual: v${currentVersion}\n\n${cleanNotes}`,
        buttons: ['Abrir página oficial en GitHub', 'Omitir esta versión', 'Más tarde'],
        defaultId: 0,
        cancelId: 2
      });

      if (response === 0) {
        shell.openExternal(htmlUrl);
      } else if (response === 1) {
        updateSettings({ skippedVersion: remoteVersion });
      }
    }
  } catch (err) {
    if (manual) {
      await dialog.showMessageBox({
        type: 'warning',
        title: 'Aviso de verificación de actualizaciones',
        message: 'No se pudo completar o verificar la actualización de forma segura.',
        detail: err.message
      });
    } else {
      console.warn('Update check aborted:', err.message);
    }
  } finally {
    isChecking = false;
  }
}

module.exports = {
  loadSettings,
  updateSettings,
  checkForUpdates
};
