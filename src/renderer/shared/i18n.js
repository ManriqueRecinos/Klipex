'use strict';

/**
 * Internacionalización de Klipex (renderer).
 *
 * Buenas prácticas aplicadas:
 * - Textos identificados por CLAVE (`toolbar.capture_region`), nunca por el texto en español.
 * - Catálogos por idioma en `shared/locales/<lang>.js` con las mismas claves (lo comprueba un test).
 * - Interpolación `{name}` y plurales con Intl.PluralRules: `{ one: '1 captura', other: '{count} capturas' }`.
 * - Cadena de respaldo: idioma elegido → español → la propia clave (nunca un hueco vacío).
 * - El HTML declara qué traducir con atributos:
 *     data-i18n="clave"               → textContent
 *     data-i18n-title / -placeholder / -aria-label / -alt="clave" → atributo
 * - Cambiar de idioma re-aplica todo al instante en todas las ventanas (evento settings:updated).
 *
 * API: KlipexI18n.t(key, params) · .apply(root) · .setLanguage(lang) · .language · .onChange(fn)
 */
(function (root) {
  const SUPPORTED = ['es', 'en', 'pt', 'de'];
  const FALLBACK = 'es';
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  const catalogs = () => root.KLIPEX_LOCALES || {};
  const listeners = new Set();
  let language = FALLBACK;
  let pluralRules = new Intl.PluralRules(FALLBACK);

  function lookup(key) {
    const own = catalogs()[language];
    if (own && Object.prototype.hasOwnProperty.call(own, key)) return own[key];
    const base = catalogs()[FALLBACK];
    if (base && Object.prototype.hasOwnProperty.call(base, key)) return base[key];
    return undefined;
  }

  function interpolate(text, params) {
    if (!params) return text;
    return text.replace(/\{(\w+)\}/g, (m, name) => (params[name] !== undefined ? String(params[name]) : m));
  }

  function t(key, params) {
    let value = lookup(key);
    if (value === undefined) return key;
    if (value && typeof value === 'object') {
      const count = params && Number(params.count);
      const form = Number.isFinite(count) ? pluralRules.select(count) : 'other';
      value = value[form] !== undefined ? value[form] : value.other;
    }
    return interpolate(String(value), params);
  }

  function apply(scope) {
    const rootEl = scope || document;
    if (!rootEl.querySelectorAll) return;
    const nodes = rootEl.nodeType === 1 ? [rootEl, ...rootEl.querySelectorAll('*')] : rootEl.querySelectorAll('*');
    nodes.forEach((el) => {
      if (!el.attributes) return;
      const textKey = el.getAttribute('data-i18n');
      if (textKey) el.textContent = t(textKey);
      ATTRS.forEach((attr) => {
        const key = el.getAttribute(`data-i18n-${attr}`);
        if (key) el.setAttribute(attr, t(key));
      });
    });
    if (rootEl === document) document.documentElement.lang = language;
  }

  function setLanguage(lang) {
    const next = SUPPORTED.includes(lang) ? lang : FALLBACK;
    const changed = next !== language;
    language = next;
    pluralRules = new Intl.PluralRules(language);
    if (typeof document !== 'undefined') apply(document);
    if (changed) listeners.forEach((fn) => { try { fn(language); } catch (_e) { /* ignore */ } });
    return language;
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  /** Aplica la fuente global elegida en Configuraciones. */
  function applyFont(font) {
    if (typeof font !== 'string' || !font.trim() || typeof document === 'undefined') return;
    document.documentElement.style.setProperty('--font-sans', font);
    let style = document.getElementById('klipex-global-font');
    if (!style) {
      style = document.createElement('style');
      style.id = 'klipex-global-font';
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = `html, body, button, input, select, textarea, label { font-family: ${font.replace(/[;{}<>]/g, '')} !important; }`;
  }

  function applySettings(settings) {
    if (!settings) return;
    applyFont(settings.fontFamily);
    setLanguage(settings.language);
  }

  const api = {
    SUPPORTED,
    t,
    apply,
    setLanguage,
    onChange,
    applyFont,
    applySettings,
    get language() { return language; }
  };
  root.KlipexI18n = api;

  // Arranque automático: idioma y fuente de los ajustes, y escucha de cambios.
  function init() {
    apply(document);
    const bridge = root.electronAPI;
    if (!bridge || !bridge.getSettings) return;
    bridge.getSettings().then(applySettings).catch(() => {});
    if (bridge.onSettingsUpdated) bridge.onSettingsUpdated(applySettings);
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof self !== 'undefined' ? self : globalThis);
