'use strict';

const SEMVER_RE = /^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/;

function parseSemver(value) {
  const m = SEMVER_RE.exec(String(value || '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** -1, 0 o 1; lanza si alguna versión no es semver estricto. */
function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) throw new Error(`Versión inválida: ${!pa ? a : b}`);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

function isNewer(remote, current) {
  try {
    return compareSemver(remote, current) > 0;
  } catch (_err) {
    return false;
  }
}

module.exports = { parseSemver, compareSemver, isNewer };
