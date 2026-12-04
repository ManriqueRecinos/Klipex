const { app, shell, BrowserWindow, ipcMain } = require('electron');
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
const MAX_NOTES_CHARS = 4000;
const SUPPORTED_LANGS = ['es', 'en', 'pt', 'de'];

let isChecking = false;

// Estado de la ventana de actualización (una sola a la vez)
let updateWin = null;
let updateInfo = null;
let updateState = { phase: 'checking' };
let downloadAbort = null;
let updateBusy = false;
let updateInstalling = false;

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

function getUiLanguage() {
  try {
    const raw = JSON.parse(fs.readFileSync(getSettingsPath(), 'utf8'));
    return SUPPORTED_LANGS.includes(raw.language) ? raw.language : 'es';
  } catch (_err) {
    return 'es';
  }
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
        res.on('error', reject);
        res.on('end', () => resolve(Buffer.concat(chunks)));
      }
    );

    req.on('timeout', () => req.destroy(new Error('Tiempo de espera agotado')));
    req.on('error', reject);
  });
}

// Descarga a disco con progreso y cancelación. Devuelve el SHA-256 (hex minúsculas) del archivo descargado.
function httpsDownloadExclusive(urlStr, destPath, opts = {}, redirectDepth = 0) {
  const { maxBytes = MAX_INSTALLER_BYTES, onProgress = null, signal = null } = opts;
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = validateRequestUrl(urlStr, redirectDepth > 0);
    } catch (err) {
      return reject(err);
    }

    let fileStream = null;
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      const cleanup = () => fs.unlink(destPath, () => {});
      if (fileStream) {
        fileStream.destroy();
        fileStream.once('close', cleanup);
      } else {
        cleanup();
      }
      reject(err);
    };

    const reqOptions = {
      headers: { 'User-Agent': `Klipex/${app.getVersion()}` },
      timeout: 60000
    };
    if (signal) reqOptions.signal = signal;

    const req = https.get(parsed, reqOptions, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if (redirectDepth >= 4) {
          return fail(new Error('Demasiadas redirecciones durante la descarga'));
        }
        settled = true; // la llamada recursiva se encarga del resultado
        const nextUrl = new URL(res.headers.location, urlStr).toString();
        return resolve(httpsDownloadExclusive(nextUrl, destPath, opts, redirectDepth + 1));
      }

      if (res.statusCode !== 200) {
        res.resume();
        return fail(new Error(`Error HTTP ${res.statusCode} al descargar instalador`));
      }

      const expectedTotal = Number(res.headers['content-length']) || 0;

      // Flag 'wx': falla si el archivo o un symlink ya existe (evita ataques TOCTOU / symlink)
      fileStream = fs.createWriteStream(destPath, { flags: 'wx', mode: 0o600 });
      const hash = crypto.createHash('sha256');
      let received = 0;
      let lastEmit = 0;

      res.on('data', (chunk) => {
        received += chunk.length;
        if (received > maxBytes) {
          req.destroy(new Error('El instalador excede el límite máximo permitido'));
          return;
        }
        hash.update(chunk);
        if (onProgress) {
          const now = Date.now();
          if (now - lastEmit > 100) {
            lastEmit = now;
            onProgress(received, expectedTotal);
          }
        }
      });

      res.on('error', fail);
      res.pipe(fileStream);

      fileStream.on('finish', () => {
        fileStream.close(() => {
          if (settled) return;
          settled = true;
          if (onProgress) onProgress(received, expectedTotal || received);
          resolve(hash.digest('hex').toLowerCase());
        });
      });

      fileStream.on('error', fail);
    });

    req.on('timeout', () => req.destroy(new Error('Tiempo de espera agotado durante la descarga')));
    req.on('error', fail);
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

function cleanupOldInstallers(updatesDir) {
  try {
    for (const entry of fs.readdirSync(updatesDir)) {
      if ((entry.startsWith('Klipex-Setup-') || entry.startsWith('ScreenShot-Setup-')) && entry.endsWith('.exe')) {
        try {
          fs.unlinkSync(path.join(updatesDir, entry));
        } catch (_e) {
          // puede estar en uso todavía; se limpiará la próxima vez
        }
      }
    }
  } catch (_e) {
    // ignore
  }
}

function preparePrivateUpdatesDir() {
  const updatesDir = path.join(app.getPath('userData'), 'updates');
  fs.mkdirSync(updatesDir, { recursive: true, mode: 0o700 });
  const stat = fs.lstatSync(updatesDir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error('Directorio de actualizaciones inválido o manipulado.');
  }
  cleanupOldInstallers(updatesDir);
  return updatesDir;
}

// Tras actualizar, borra el instalador sobrante (con un retraso para que el instalador haya terminado).
app.whenReady().then(() => {
  setTimeout(() => {
    cleanupOldInstallers(path.join(app.getPath('userData'), 'updates'));
  }, 30000);
});

/* ------------------------------------------------------------------ */
/* Ventana de actualización (modal propio: busca, muestra y descarga)  */
/* ------------------------------------------------------------------ */

function isUpdateWindowOpen() {
  return Boolean(updateWin && !updateWin.isDestroyed());
}

function isUpdateSender(event) {
  return isUpdateWindowOpen() && event.sender === updateWin.webContents;
}

// Guarda el estado actual (para ventanas que aún se están cargando) y lo envía a la ventana.
function setUpdateState(payload) {
  updateState = payload;
  if (isUpdateWindowOpen()) {
    updateWin.webContents.send('update:state', payload);
  }
}

function availableState() {
  return {
    phase: 'available',
    next: updateInfo.remoteVersion,
    notes: updateInfo.notes,
    canAutoInstall: updateInfo.canAutoInstall
  };
}

function openUpdateWindow() {
  if (isUpdateWindowOpen()) {
    updateWin.show();
    updateWin.focus();
    return;
  }

  updateInfo = null;
  updateState = { phase: 'checking' };
  updateBusy = false;
  updateInstalling = false;
  downloadAbort = null;

  updateWin = new BrowserWindow({
    width: 500,
    height: 460,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    title: 'Klipex',
    backgroundColor: '#081f2b',
    icon: path.join(__dirname, '..', 'assets', 'logo.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: [`--app-version=${app.getVersion()}`]
    }
  });

  updateWin.setMenuBarVisibility(false);
  updateWin.loadFile(path.join(__dirname, 'update.html'));
  updateWin.once('ready-to-show', () => {
    if (isUpdateWindowOpen()) updateWin.show();
  });
  updateWin.on('closed', () => {
    if (downloadAbort) downloadAbort.abort();
    downloadAbort = null;
    updateWin = null;
    if (!updateInstalling) updateBusy = false;
  });
}

async function runAutoUpdate() {
  const info = updateInfo;
  if (!info || !info.canAutoInstall) throw new Error('Esta instalación no admite actualización automática.');

  const { installerAsset, sumsAsset, remoteVersion } = info;

  setUpdateState({ phase: 'preparing' });
  const sumsBuffer = await httpsGetBuffer(sumsAsset.browser_download_url, MAX_METADATA_BYTES);
  const expectedSha256 = extractExpectedSha256(sumsBuffer.toString('utf8'), 'Klipex-Setup.exe');
  if (!expectedSha256 || !/^[a-f0-9]{64}$/i.test(expectedSha256)) {
    throw new Error('No se encontró un hash SHA-256 válido para Klipex-Setup.exe en SHA256SUMS.txt.');
  }

  const updatesDir = preparePrivateUpdatesDir();
  const safeVersion = remoteVersion.replace(/[^0-9.]/g, '');
  const randomNonce = crypto.randomBytes(6).toString('hex');
  const installerPath = path.join(updatesDir, `Klipex-Setup-${safeVersion}-${randomNonce}.exe`);

  downloadAbort = new AbortController();
  setUpdateState({ phase: 'downloading', received: 0, total: 0 });

  let actualSha256;
  try {
    actualSha256 = await httpsDownloadExclusive(installerAsset.browser_download_url, installerPath, {
      signal: downloadAbort.signal,
      onProgress: (received, total) => setUpdateState({ phase: 'downloading', received, total })
    });
  } finally {
    downloadAbort = null;
  }

  setUpdateState({ phase: 'verifying' });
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

  // Hash verificado: lanzar el instalador en modo /SILENT (muestra solo su ventana de progreso),
  // cerrar Klipex y relanzarlo al terminar (/RELAUNCH=1 lo interpreta installer.iss).
  setUpdateState({ phase: 'installing' });
  updateInstalling = true;

  const instLang = getUiLanguage() === 'es' ? 'spanish' : 'english';
  const args = [
    '/SILENT',
    '/SUPPRESSMSGBOXES',
    '/NORESTART',
    '/CLOSEAPPLICATIONS',
    `/LANG=${instLang}`,
    '/RELAUNCH=1'
  ];

  await new Promise((resolve, reject) => {
    const child = spawn(installerPath, args, { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });

  // Pequeña pausa para que el usuario vea el estado "Instalando" y luego salir para liberar los archivos.
  setTimeout(() => {
    app.quit();
    setTimeout(() => app.exit(0), 5000); // salvavidas si algo bloquea el cierre
  }, 1200);
}

ipcMain.on('update:ready', (event) => {
  if (!isUpdateSender(event)) return;
  event.sender.send('update:init', {
    current: app.getVersion(),
    lang: getUiLanguage()
  });
  event.sender.send('update:state', updateState);
});

ipcMain.on('update:action', (event, action) => {
  if (!isUpdateSender(event) || typeof action !== 'string') return;

  switch (action) {
    case 'install':
    case 'retry':
      if (updateBusy || !updateInfo || !updateInfo.canAutoInstall) return;
      updateBusy = true;
      runAutoUpdate()
        .catch((err) => {
          updateInstalling = false;
          if (err && err.name === 'AbortError') {
            setUpdateState(availableState());
          } else {
            setUpdateState({
              phase: 'error',
              message: (err && err.message) || 'Error desconocido',
              retryAction: 'retry',
              canAutoInstall: true
            });
          }
        })
        .finally(() => {
          if (!updateInstalling) updateBusy = false;
        });
      break;
    case 'recheck':
      if (!isChecking && !updateBusy) checkForUpdates({ manual: true });
      break;
    case 'cancel':
      if (downloadAbort) downloadAbort.abort();
      break;
    case 'skip':
      if (updateInfo) updateSettings({ skippedVersion: updateInfo.remoteVersion });
      if (isUpdateWindowOpen()) updateWin.close();
      break;
    case 'later':
    case 'close':
      if (!updateInstalling && isUpdateWindowOpen()) updateWin.close();
      break;
    case 'github':
      shell.openExternal(updateInfo ? updateInfo.htmlUrl : `${GITHUB_RELEASES_HTML_PREFIX}latest`);
      break;
    default:
      break;
  }
});

/* ------------------------------------------------------------------ */
/* Comprobación de versión                                             */
/* ------------------------------------------------------------------ */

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

  // Búsqueda manual: el modal se abre ya, y todo (buscando / al día / error / nueva versión) se ve ahí.
  if (manual) {
    openUpdateWindow();
    setUpdateState({ phase: 'checking' });
  }

  try {
    const rawJson = await httpsGetBuffer(GITHUB_API_URL, MAX_METADATA_BYTES);
    const release = JSON.parse(rawJson.toString('utf8'));
    updateSettings({ lastUpdateCheckAt: new Date().toISOString() });

    const tagName = String(release.tag_name || '').trim();
    const remoteVersion = tagName.replace(/^v/, '');
    const currentVersion = app.getVersion();

    if (!/^v?\d+\.\d+\.\d+$/.test(tagName) || !isNewerSemver(remoteVersion, currentVersion)) {
      if (manual) setUpdateState({ phase: 'uptodate' });
      return;
    }

    if (!manual && settings.skippedVersion === remoteVersion) {
      return;
    }

    // Si el usuario cerró el modal mientras se buscaba, no lo volvemos a abrir por una búsqueda manual.
    if (manual && !isUpdateWindowOpen()) return;

    const assets = Array.isArray(release.assets) ? release.assets : [];
    const winInstallerAsset = assets.find(
      (a) => a.name === 'Klipex-Setup.exe' && String(a.browser_download_url || '').startsWith(GITHUB_RELEASE_DL_PREFIX)
    );
    const sumsAsset = assets.find(
      (a) => a.name === 'SHA256SUMS.txt' && String(a.browser_download_url || '').startsWith(GITHUB_RELEASE_DL_PREFIX)
    );

    const canAutoInstall =
      process.platform === 'win32' &&
      app.isPackaged &&
      !process.env.PORTABLE_EXECUTABLE_DIR &&
      Boolean(winInstallerAsset && sumsAsset);

    const rawNotes = String(release.body || '').trim();
    const notes = rawNotes.length > MAX_NOTES_CHARS ? `${rawNotes.slice(0, MAX_NOTES_CHARS)}...` : rawNotes;
    const htmlUrl = typeof release.html_url === 'string' && release.html_url.startsWith(GITHUB_RELEASES_HTML_PREFIX)
      ? release.html_url
      : `${GITHUB_RELEASES_HTML_PREFIX}latest`;

    // No pisar una descarga/instalación que ya esté en curso en el modal.
    if (updateBusy) return;

    openUpdateWindow();
    updateInfo = {
      remoteVersion,
      notes,
      htmlUrl,
      canAutoInstall,
      installerAsset: winInstallerAsset,
      sumsAsset
    };
    setUpdateState(availableState());
  } catch (err) {
    if (manual) {
      setUpdateState({
        phase: 'error',
        message: err.message,
        retryAction: 'recheck',
        canAutoInstall: false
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