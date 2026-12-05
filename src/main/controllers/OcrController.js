'use strict';

const { INVOKE } = require('../ipc/channels');
const { validators: v } = require('../ipc/validators');

/** OCR: devuelve líneas/palabras con coordenadas; la vista decide qué copiar. */
class OcrController {
  constructor({ ocr }) {
    this.ocr = ocr;
  }

  register(router) {
    router.handle(INVOKE.OCR_EXTRACT, [v.pngDataUrl], async (_e, dataUrl) => {
      const result = await this.ocr.recognize(dataUrl);
      return { ok: true, lines: result.lines, text: result.text };
    }, { from: ['crop', 'editor'] });
  }
}

module.exports = { OcrController };
