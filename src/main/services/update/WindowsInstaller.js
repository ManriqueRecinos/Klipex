'use strict';

const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');

/** Lanza el instalador Inno Setup en modo silencioso y valida Authenticode si se exige. */
class WindowsInstaller {
  constructor({ platform = process.platform, isPackaged, env = process.env }) {
    Object.assign(this, { platform, isPackaged, env });
  }

  /** Solo la versión instalada en Windows se actualiza sola (no la portable ni el modo desarrollo). */
  canAutoInstall() {
    return this.platform === 'win32' && this.isPackaged && !this.env.PORTABLE_EXECUTABLE_DIR;
  }

  installDir() {
    return path.dirname(process.execPath);
  }

  /** El parche delta escribe sobre la instalación: solo si se puede sin permisos de administrador. */
  canDelta() {
    if (!this.canAutoInstall()) return false;
    const probe = path.join(this.installDir(), `.klipex-write-${process.pid}`);
    try {
      fs.writeFileSync(probe, '');
      fs.unlinkSync(probe);
      return fs.existsSync(path.join(this.installDir(), 'resources', 'app.asar'));
    } catch (_err) {
      return false;
    }
  }

  launchScript(scriptPath) {
    const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath];
    return new Promise((resolve, reject) => {
      const child = spawn('powershell.exe', args, { detached: true, stdio: 'ignore', windowsHide: true });
      child.once('error', reject);
      child.once('spawn', () => {
        child.unref();
        resolve();
      });
    });
  }

  verifyAuthenticode(filePath) {
    const script = '$s = Get-AuthenticodeSignature -LiteralPath $args[0]; [Console]::Out.Write($s.Status.ToString())';
    return new Promise((resolve, reject) => {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script, filePath],
        { timeout: 30000, windowsHide: true },
        (err, stdout) => {
          if (err) return reject(new Error('No se pudo comprobar la firma Authenticode.'));
          if (String(stdout).trim() !== 'Valid') return reject(new Error(`Firma Authenticode no válida (${String(stdout).trim() || 'desconocida'}).`));
          return resolve();
        }
      );
    });
  }

  launch(filePath, language) {
    const args = [
      '/SILENT',
      '/SUPPRESSMSGBOXES',
      '/NORESTART',
      '/CLOSEAPPLICATIONS',
      `/LANG=${language === 'es' ? 'spanish' : 'english'}`,
      '/RELAUNCH=1'
    ];
    return new Promise((resolve, reject) => {
      const child = spawn(filePath, args, { detached: true, stdio: 'ignore', windowsHide: false });
      child.once('error', reject);
      child.once('spawn', () => {
        child.unref();
        resolve();
      });
    });
  }
}

module.exports = { WindowsInstaller };
