'use strict';

const { INVOKE } = require('../ipc/channels');
const { validators: v } = require('../ipc/validators');

/** Sección "Reportar un problema" de Configuraciones. */
class BugReportController {
  constructor({ reports }) {
    this.reports = reports;
  }

  register(router) {
    router.handle(INVOKE.BUG_SUBMIT, [v.bugReport], (_e, report) => this.reports.submit({
      title: report.title.trim(),
      description: report.description.trim(),
      steps: (report.steps || '').trim(),
      contact: (report.contact || '').trim(),
      includeSystemInfo: report.includeSystemInfo === true,
      images: report.images
    }), { from: ['settings'] });
  }
}

module.exports = { BugReportController };
