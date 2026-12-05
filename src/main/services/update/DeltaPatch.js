'use strict';

/**
 * Actualizaciones delta por bloques.
 *
 * Un parche describe cómo reconstruir, a partir de la instalación actual, los archivos que
 * cambian en la versión nueva. Cada archivo nuevo se parte en bloques de tamaño fijo: un
 * bloque idéntico a uno del archivo anterior se copia del disco ("copia del bloque k") y el
 * resto viaja dentro del parche. Así, Klipex.exe (que solo cambia en el hash del asar que
 * lleva incrustado) cuesta unos pocos KB en lugar de ~180 MB.
 *
 * Formato (todo gzip): [u32 BE longitud del JSON][JSON de cabecera][datos de bloques nuevos]
 *   cabecera = { format: 1, from, to, blockSize, removed: [ruta],
 *                files: [{ path, size, sha256, source: { sha256 } | null, ops: [k | -1] }] }
 *   ops: k >= 0 copia el bloque k del archivo instalado en la misma ruta; -1 toma el
 *        siguiente bloque de los datos del parche.
 *
 * El parche en sí está cubierto por el SHA-256 del manifiesto firmado; además cada archivo
 * de origen y de destino se verifica por SHA-256 antes de tocar la instalación.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const FORMAT = 1;
const DEFAULT_BLOCK = 64 * 1024;
const MAX_HEADER = 8 * 1024 * 1024;

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/** Rutas relativas con '/' y sin escapar del directorio de instalación. */
function safeRelative(rel) {
  const s = String(rel || '');
  if (!s || s.includes('\\') || s.includes('\0') || s.startsWith('/') || /^[a-zA-Z]:/.test(s)) return false;
  return s.split('/').every((part) => part && part !== '.' && part !== '..');
}

function listFiles(root) {
  const out = [];
  const walk = (dir, prefix) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path.join(dir, entry.name), rel);
      else if (entry.isFile()) out.push(rel);
    }
  };
  walk(root, '');
  return out.sort();
}

/** Genera el parche entre dos árboles de archivos. Devuelve { buffer, stats }. */
function createDelta(oldDir, newDir, { from, to, blockSize = DEFAULT_BLOCK } = {}) {
  const oldFiles = new Set(listFiles(oldDir));
  const newFiles = listFiles(newDir);
  const files = [];
  const chunks = [];
  let reused = 0;
  let shipped = 0;
  for (const rel of newFiles) {
    const next = fs.readFileSync(path.join(newDir, rel));
    const prev = oldFiles.has(rel) ? fs.readFileSync(path.join(oldDir, rel)) : null;
    if (prev && prev.equals(next)) continue;
    const index = new Map();
    if (prev) {
      for (let k = 0, off = 0; off < prev.length; k += 1, off += blockSize) {
        const h = sha256(prev.subarray(off, off + blockSize));
        if (!index.has(h)) index.set(h, k);
      }
    }
    const ops = [];
    for (let off = 0; off < next.length; off += blockSize) {
      const block = next.subarray(off, off + blockSize);
      const k = index.get(sha256(block));
      // Solo se reutilizan bloques completos con el mismo tamaño (el último puede ser menor).
      if (k !== undefined && prev.subarray(k * blockSize, k * blockSize + blockSize).length === block.length) {
        ops.push(k);
        reused += block.length;
      } else {
        ops.push(-1);
        chunks.push(block);
        shipped += block.length;
      }
    }
    files.push({ path: rel, size: next.length, sha256: sha256(next), source: prev ? { sha256: sha256(prev) } : null, ops });
  }
  const newSet = new Set(newFiles);
  const removed = [...oldFiles].filter((rel) => !newSet.has(rel));
  const header = Buffer.from(JSON.stringify({ format: FORMAT, from, to, blockSize, removed, files }), 'utf8');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(header.length);
  const buffer = zlib.gzipSync(Buffer.concat([len, header, ...chunks]), { level: 9 });
  return { buffer, stats: { changed: files.length, removed: removed.length, reused, shipped, size: buffer.length } };
}

function readHeader(raw) {
  if (raw.length < 4) throw new Error('Parche delta truncado.');
  const n = raw.readUInt32BE(0);
  if (n <= 0 || n > MAX_HEADER || 4 + n > raw.length) throw new Error('Cabecera del parche delta inválida.');
  const h = JSON.parse(raw.subarray(4, 4 + n).toString('utf8'));
  if (!h || h.format !== FORMAT || !Number.isSafeInteger(h.blockSize) || h.blockSize < 1024) throw new Error('Formato de parche delta no soportado.');
  if (!Array.isArray(h.files) || !Array.isArray(h.removed)) throw new Error('Parche delta incompleto.');
  [...h.files.map((f) => f.path), ...h.removed].forEach((rel) => {
    if (!safeRelative(rel)) throw new Error(`Ruta no permitida en el parche delta: ${rel}`);
  });
  return { header: h, dataStart: 4 + n };
}

/**
 * Reconstruye en stagingDir los archivos nuevos usando installDir como origen.
 * No modifica installDir. Lanza si algún hash no coincide (el llamador vuelve al instalador completo).
 */
async function applyDelta(gz, installDir, stagingDir, { expectFrom, expectTo, fsImpl = fs } = {}) {
  const raw = zlib.gunzipSync(gz, { maxOutputLength: 1024 * 1024 * 1024 });
  const { header, dataStart } = readHeader(raw);
  if (expectFrom && header.from !== expectFrom) throw new Error('El parche delta no es para la versión instalada.');
  if (expectTo && header.to !== expectTo) throw new Error('El parche delta no corresponde a la versión nueva.');
  const bs = header.blockSize;
  let cursor = dataStart;
  for (const file of header.files) {
    let prev = null;
    if (file.source) {
      prev = fsImpl.readFileSync(path.join(installDir, ...file.path.split('/')));
      if (sha256(prev) !== file.source.sha256) throw new Error(`La instalación actual no coincide (${file.path}).`);
    }
    const parts = [];
    let remaining = file.size;
    for (const op of file.ops) {
      const len = Math.min(bs, remaining);
      if (op === -1) {
        if (cursor + len > raw.length) throw new Error('Datos del parche delta truncados.');
        parts.push(raw.subarray(cursor, cursor + len));
        cursor += len;
      } else {
        if (!prev || !Number.isSafeInteger(op) || op < 0) throw new Error('Operación de parche inválida.');
        const block = prev.subarray(op * bs, op * bs + len);
        if (block.length !== len) throw new Error('Bloque de origen fuera de rango.');
        parts.push(block);
      }
      remaining -= len;
    }
    const out = Buffer.concat(parts);
    if (remaining !== 0 || out.length !== file.size || sha256(out) !== file.sha256) throw new Error(`Archivo reconstruido incorrecto (${file.path}).`);
    const dest = path.join(stagingDir, ...file.path.split('/'));
    fsImpl.mkdirSync(path.dirname(dest), { recursive: true });
    fsImpl.writeFileSync(dest, out);
  }
  if (cursor !== raw.length) throw new Error('El parche delta tiene datos sobrantes.');
  return { files: header.files.map((f) => f.path), removed: header.removed, from: header.from, to: header.to };
}

const psQuote = (s) => `'${String(s).replace(/'/g, "''")}'`;

/**
 * Script de PowerShell que, cuando Klipex se cierra, sustituye los archivos, guarda copia de
 * los originales para revertir si algo falla, actualiza la versión mostrada en "Aplicaciones"
 * y vuelve a abrir Klipex.
 */
function swapScript({ pid, stagingDir, installDir, files, removed, version, exeName = 'Klipex.exe', appId = '{D8A4E2F1-9C3B-4A7E-8B12-5F6E9A0C1D23}_is1' }) {
  const list = (arr) => (arr.length ? arr.map((p) => psQuote(p.replace(/\//g, '\\'))).join(',') : '');
  return [
    '$ErrorActionPreference = "Stop"',
    `$pidToWait = ${Number(pid)}`,
    `$staging = ${psQuote(stagingDir)}`,
    `$install = ${psQuote(installDir)}`,
    `$backup = Join-Path $staging '..\\delta-backup'`,
    `$files = @(${list(files)})`,
    `$removed = @(${list(removed)})`,
    'try { Wait-Process -Id $pidToWait -Timeout 60 -ErrorAction SilentlyContinue } catch {}',
    'Start-Sleep -Milliseconds 500',
    'if (Test-Path -LiteralPath $backup) { Remove-Item -LiteralPath $backup -Recurse -Force }',
    '$done = @()',
    'try {',
    '  foreach ($rel in ($files + $removed)) {',
    '    $target = Join-Path $install $rel',
    '    if (Test-Path -LiteralPath $target) {',
    '      $b = Join-Path $backup $rel',
    '      New-Item -ItemType Directory -Force -Path (Split-Path $b) | Out-Null',
    '      Copy-Item -LiteralPath $target -Destination $b -Force',
    '    }',
    '  }',
    '  foreach ($rel in $files) {',
    '    $target = Join-Path $install $rel',
    '    New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null',
    '    Copy-Item -LiteralPath (Join-Path $staging $rel) -Destination $target -Force',
    '    $done += $rel',
    '  }',
    '  foreach ($rel in $removed) { $t = Join-Path $install $rel; if (Test-Path -LiteralPath $t) { Remove-Item -LiteralPath $t -Force } }',
    `  $key = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${appId}'`,
    `  if (Test-Path $key) { Set-ItemProperty -Path $key -Name DisplayVersion -Value ${psQuote(version)} }`,
    '} catch {',
    '  foreach ($rel in ($files + $removed)) {',
    '    $b = Join-Path $backup $rel',
    '    $target = Join-Path $install $rel',
    '    if (Test-Path -LiteralPath $b) { Copy-Item -LiteralPath $b -Destination $target -Force }',
    '    elseif ($done -contains $rel) { Remove-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue }',
    '  }',
    '}',
    `Start-Process -FilePath (Join-Path $install ${psQuote(exeName)})`,
    'Remove-Item -LiteralPath $staging -Recurse -Force -ErrorAction SilentlyContinue',
    'Remove-Item -LiteralPath $backup -Recurse -Force -ErrorAction SilentlyContinue',
    ''
  ].join('\r\n');
}

module.exports = { createDelta, applyDelta, swapScript, safeRelative, listFiles, DEFAULT_BLOCK };
