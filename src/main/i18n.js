'use strict';

/**
 * Traducciones del proceso principal (bandeja, diálogos). Usa los mismos catálogos
 * que las vistas (src/renderer/shared/locales), así hay una sola fuente de verdad.
 */
const CATALOGS = {
  es: require('../renderer/shared/locales/es'),
  en: require('../renderer/shared/locales/en'),
  pt: require('../renderer/shared/locales/pt'),
  de: require('../renderer/shared/locales/de')
};

function createTranslator(getLanguage) {
  return function t(key, params) {
    const lang = CATALOGS[getLanguage()] ? getLanguage() : 'es';
    let value = Object.prototype.hasOwnProperty.call(CATALOGS[lang], key) ? CATALOGS[lang][key] : CATALOGS.es[key];
    if (value === undefined) return key;
    if (value && typeof value === 'object') {
      const count = params && Number(params.count);
      value = Number.isFinite(count) ? value[new Intl.PluralRules(lang).select(count)] || value.other : value.other;
    }
    return String(value).replace(/\{(\w+)\}/g, (m, name) => (params && params[name] !== undefined ? String(params[name]) : m));
  };
}

module.exports = { createTranslator, CATALOGS };
