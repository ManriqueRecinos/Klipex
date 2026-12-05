#!/usr/bin/env node
'use strict';

/**
 * Describe la versión base de un parche delta para sign-manifest.js.
 *   node scripts/delta-base.js <exe anterior> <X.Y.Z anterior> <salida.json>
 */
const fs = require('fs');
const crypto = require('crypto');

const [exe, from, out] = process.argv.slice(2);
if (!exe || !/^\d+\.\d+\.\d+$/.test(from || '') || !out) {
  console.error('Uso: node scripts/delta-base.js <exe anterior> <X.Y.Z> <salida.json>');
  process.exit(1);
}
const fromSha256 = crypto.createHash('sha256').update(fs.readFileSync(exe)).digest('hex');
fs.writeFileSync(out, JSON.stringify({ from, fromSha256 }));
console.log(`delta desde ${from} (${fromSha256})`);
