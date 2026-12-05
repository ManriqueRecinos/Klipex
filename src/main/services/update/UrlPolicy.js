'use strict';

const CDN_HOSTS = Object.freeze(['objects.githubusercontent.com', 'release-assets.githubusercontent.com']);

/**
 * Política de URLs del actualizador: solo HTTPS, solo la API y las descargas del
 * repositorio oficial, y en redirecciones solo los CDN oficiales de GitHub.
 */
class UrlPolicy {
  constructor({ owner, name }) {
    const repo = `${owner}/${name}`;
    this.apiLatest = `https://api.github.com/repos/${repo}/releases/latest`;
    this.downloadPrefix = `https://github.com/${repo}/releases/download/`;
    this.releasesPage = `https://github.com/${repo}/releases/`;
  }

  check(rawUrl, { redirect = false } = {}) {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) {
      throw new Error(`URL no permitida: ${url.protocol}//${url.host}`);
    }
    const href = url.toString();
    if (href === this.apiLatest || href.startsWith(this.downloadPrefix)) return url;
    if (redirect && CDN_HOSTS.includes(url.hostname)) return url;
    throw new Error(`Host no autorizado para actualizaciones: ${url.hostname}`);
  }

  isReleaseAsset(rawUrl) {
    return typeof rawUrl === 'string' && rawUrl.startsWith(this.downloadPrefix);
  }

  releasePageOr(rawUrl) {
    return typeof rawUrl === 'string' && rawUrl.startsWith(this.releasesPage) ? rawUrl : `${this.releasesPage}latest`;
  }
}

module.exports = { UrlPolicy, CDN_HOSTS };
