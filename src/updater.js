const { app, dialog, shell } = require('electron');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');

const GITHUB_LATEST_RELEASE_URL = 'https://api.github.com/repos/ManriqueRecinos/ScreenShot/releases/latest';
const ALLOWED_HOSTS = new Set([
  'api.github.com',
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com'
]);
const AUTO_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000; // 12 horas

let isChecking = false;

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadSettings() {
  const defaults = {
    autoCheckUpdates: true,
    skippedVersion: null,
    lastUpdateCheckAt: null
  };
  try {
    const filePath = getSettingsPath();
    if (!fs.existsSync(filePath)) return defaults;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return {
      autoCheckUpdates: typeof raw.autoCheckUpdates === 'boolean' ? raw.autoCheckUpdates : true,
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
    fs.writeFileSync(filePath, JSON.stringify(next, null, 2), 'utf8');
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

function assertAllowedHttpsUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error(`Protocolo inseguro rechazado: ${parsed.protocol}`);
  }
  if (!ALLOWED_HOSTS.has(parsed.hostname) && !parsed.hostname.endsWith('.githubusercontent.com')) {
    throw new Error(`Host de descarga no autorizado: ${parsed.hostname}`);
  }
  return parsed;
}

function httpsGetBuffer(urlStr, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = assertAllowedHttpsUrl(urlStr);
    } catch (err) {
      return reject(err);
    }

    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': `ScreenShot/${app.getVersion()}`,
          Accept: 'application/vnd.github+json'
        },
        timeout: 15000
      },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (maxRedirects <= 0) {
            return reject(new Error('Demasiadas redirecciones HTTP'));
          }
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          return resolve(httpsGetBuffer(nextUrl, maxRedirects - 1));
        }

        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Respuesta HTTP ${res.statusCode}`));
        }

        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tiempo de espera agotado al conectar con GitHub'));
    });
    req.on('error', reject);
  });
}

function httpsDownloadToFile(urlStr, destPath, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = assertAllowedHttpsUrl(urlStr);
    } catch (err) {
      return reject(err);
    }

    const req = https.get(
      parsed,
      {
        headers: { 'User-Agent': `ScreenShot/${app.getVersion()}` },
        timeout: 60000
      },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (maxRedirects <= 0) {
            return reject(new Error('Demasiadas redirecciones durante la descarga'));
          }
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          return resolve(httpsDownloadToFile(nextUrl, destPath, maxRedirects - 1));
        }

        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Error HTTP ${res.statusCode} al descargar actualización`));
        }

        const fileStream = fs.createWriteStream(destPath);
        const hash = crypto.createHash('sha256');

        res.on('data', (chunk) => hash.update(chunk));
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

    req.on('timeout', () => {
      req.destroy(new Error('Tiempo de espera agotado durante la descarga'));
    });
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
    const match = /^([a-f0-9]{64})\s+\*?(.+)$/i.exec(trimmed);
    if (match && path.basename(match[2].trim()) === assetName) {
      return match[1].toLowerCase();
    }
  }
  return null;
}

async function downloadAndInstallWindowsUpdate(installerAsset, sumsAsset, remoteVersion) {
  const sumsBuffer = await httpsGetBuffer(sumsAsset.browser_download_url);
  const expectedSha256 = extractExpectedSha256(sumsBuffer.toString('utf8'), installerAsset.name);

  if (!expectedSha256 || !/^[a-f0-9]{64}$/i.test(expectedSha256)) {
    throw new Error('No se encontró un hash SHA-256 válido para ScreenShot-Setup.exe en SHA256SUMS.txt.');
  }

  const tempInstallerPath = path.join(
    os.tmpdir(),
    `ScreenShot-Setup-${remoteVersion}-${Date.now()}.exe`
  );

  const actualSha256 = await httpsDownloadToFile(installerAsset.browser_download_url, tempInstallerPath);

  if (actualSha256 !== expectedSha256) {
    try {
      fs.unlinkSync(tempInstallerPath);
    } catch (_e) {
      // ignore
    }
    throw new Error(
      `Verificación de seguridad SHA-256 fallida.\nEsperado: ${expectedSha256}\nRecibido: ${actualSha256}`
    );
  }

  const child = spawn(
    tempInstallerPath,
    ['/SILENT', '/CLOSEAPPLICATIONS', '/RESTARTAPPLICATIONS'],
    {
      detached: true,
      stdio: 'ignore'
    }
  );
  child.unref();
  app.quit();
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
    const rawJson = await httpsGetBuffer(GITHUB_LATEST_RELEASE_URL);
    const release = JSON.parse(rawJson.toString('utf8'));
    updateSettings({ lastUpdateCheckAt: new Date().toISOString() });

    const tagName = String(release.tag_name || '').trim();
    if (!/^v?\d+\.\d+\.\d+$/.test(tagName)) {
      if (manual) {
        await dialog.showMessageBox({
          type: 'info',
          title: 'Actualizaciones de ScreenShot',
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
          message: `ScreenShot v${currentVersion} está actualizado.`,
          detail: 'Ya cuentas con la última versión publicada en GitHub Releases.'
        });
      }
      return;
    }

    if (!manual && settings.skippedVersion === remoteVersion) {
      return;
    }

    const assets = Array.isArray(release.assets) ? release.assets : [];
    const winInstallerAsset = assets.find((a) => a.name === 'ScreenShot-Setup.exe');
    const sumsAsset = assets.find((a) => a.name === 'SHA256SUMS.txt');
    const canAutoInstallWin =
      process.platform === 'win32' &&
      app.isPackaged &&
      !process.env.PORTABLE_EXECUTABLE_DIR &&
      Boolean(winInstallerAsset && sumsAsset);

    const rawNotes = String(release.body || '').trim();
    const cleanNotes = rawNotes.length > 700 ? `${rawNotes.slice(0, 700)}...` : rawNotes;
    const htmlUrl = typeof release.html_url === 'string' && release.html_url.startsWith('https://github.com/')
      ? release.html_url
      : 'https://github.com/ManriqueRecinos/ScreenShot/releases/latest';

    if (canAutoInstallWin) {
      const { response } = await dialog.showMessageBox({
        type: 'info',
        title: `Actualización disponible — v${remoteVersion}`,
        message: `Hay una nueva versión de ScreenShot disponible (v${remoteVersion}).`,
        detail: `Versión actual: v${currentVersion}\nSe verificará el hash SHA-256 antes de instalar.\n\n${cleanNotes}`,
        buttons: ['Descargar e instalar ahora', 'Ver en GitHub', 'Omitir esta versión', 'Más tarde'],
        defaultId: 0,
        cancelId: 3
      });

      if (response === 0) {
        await downloadAndInstallWindowsUpdate(winInstallerAsset, sumsAsset, remoteVersion);
      } else if (response === 1) {
        shell.openExternal(htmlUrl);
      } else if (response === 2) {
        updateSettings({ skippedVersion: remoteVersion });
      }
    } else {
      const { response } = await dialog.showMessageBox({
        type: 'info',
        title: `Actualización disponible — v${remoteVersion}`,
        message: `ScreenShot v${remoteVersion} ya está disponible para descargar.`,
        detail: `Versión actual: v${currentVersion}\n\n${cleanNotes}`,
        buttons: ['Abrir página de descarga', 'Omitir esta versión', 'Más tarde'],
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
        title: 'No se pudo comprobar actualizaciones',
        message: 'Ocurrió un problema al consultar o verificar la actualización.',
        detail: err.message
      });
    } else {
      console.warn('Background update check skipped:', err.message);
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
