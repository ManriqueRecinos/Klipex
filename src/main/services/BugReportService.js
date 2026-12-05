'use strict';

const path = require('path');
const os = require('os');

const SUPPORT_EMAIL = 'manrique.recinos23@gmail.com';
const MAX_MAILTO_BODY = 1800; // los clientes de correo truncan URLs mailto largas
const PNG_PREFIX = 'data:image/png;base64,';

/**
 * Reporte de errores para usuarios que no usan GitHub. Un enlace mailto no puede
 * llevar adjuntos, así que se guarda una carpeta con el informe y las capturas,
 * se abre el correo ya redactado y la carpeta para arrastrar las imágenes.
 */
class BugReportService {
  constructor({ shell, fsImpl = require('fs'), reportsDir, appVersion, platform = process.platform }) {
    Object.assign(this, { shell, fs: fsImpl, reportsDir, appVersion, platform });
  }

  systemInfo() {
    return [
      `Klipex ${this.appVersion}`,
      `${os.type()} ${os.release()} (${this.platform} ${os.arch()})`,
      `Electron ${process.versions.electron || '-'} · Chrome ${process.versions.chrome || '-'}`
    ].join('\n');
  }

  static markdown(report, systemInfo) {
    const parts = [`# ${report.title}`, '', '## Descripción', report.description];
    if (report.steps) parts.push('', '## Pasos para reproducir', report.steps);
    if (report.contact) parts.push('', '## Contacto', report.contact);
    if (systemInfo) parts.push('', '## Sistema', systemInfo);
    if (report.images.length) parts.push('', `## Capturas`, ...report.images.map((_i, n) => `- captura-${n + 1}.png`));
    return `${parts.join('\n')}\n`;
  }

  static mailtoUrl(report, systemInfo, folder) {
    const lines = [report.description];
    if (report.steps) lines.push('', 'Pasos:', report.steps);
    if (report.contact) lines.push('', `Contacto: ${report.contact}`);
    if (systemInfo) lines.push('', systemInfo);
    if (report.images.length) lines.push('', `Adjunta las ${report.images.length} captura(s) de: ${folder}`);
    let body = lines.join('\n');
    if (body.length > MAX_MAILTO_BODY) body = `${body.slice(0, MAX_MAILTO_BODY)}…\n(Informe completo en ${folder}${path.sep}reporte.md)`;
    const subject = `[Klipex bug] ${report.title}`.slice(0, 150);
    return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  async submit(report) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const folder = path.join(this.reportsDir, `reporte-${stamp}`);
    await this.fs.promises.mkdir(folder, { recursive: true });
    const info = report.includeSystemInfo ? this.systemInfo() : '';
    await this.fs.promises.writeFile(path.join(folder, 'reporte.md'), BugReportService.markdown(report, info), 'utf8');
    for (let i = 0; i < report.images.length; i++) {
      await this.fs.promises.writeFile(path.join(folder, `captura-${i + 1}.png`), Buffer.from(report.images[i].slice(PNG_PREFIX.length), 'base64'));
    }
    await this.shell.openExternal(BugReportService.mailtoUrl(report, info, folder));
    if (report.images.length) await this.shell.openPath(folder);
    return { ok: true, folder };
  }
}

module.exports = { BugReportService, SUPPORT_EMAIL };
