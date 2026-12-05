'use strict';

const path = require('path');

/**
 * Resuelve `relative` dentro de `baseDir` y lanza si el resultado escapa de él
 * (../, rutas absolutas, otra unidad en Windows). Es la única forma permitida de
 * convertir datos recibidos (ids, nombres) en rutas de disco.
 */
function resolveInside(baseDir, relative) {
  if (typeof relative !== 'string' || relative.length === 0 || relative.includes('\0')) {
    throw new Error('Ruta inválida.');
  }
  const base = path.resolve(baseDir);
  const target = path.resolve(base, relative);
  const rel = path.relative(base, target);
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Ruta fuera del directorio permitido.');
  }
  return target;
}

function isInside(baseDir, candidate) {
  const rel = path.relative(path.resolve(baseDir), path.resolve(candidate));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/** Catálogo de rutas de la aplicación (código empaquetado y datos del usuario). */
function createAppPaths({ srcDir, userDataDir }) {
  const rendererDir = path.join(srcDir, 'renderer');
  return Object.freeze({
    srcDir,
    rendererDir,
    preload: path.join(srcDir, 'preload', 'index.js'),
    assetsDir: path.join(srcDir, '..', 'assets'),
    appIcon: path.join(srcDir, '..', 'assets', 'logo.png'),
    userDataDir,
    settingsFile: path.join(userDataDir, 'settings.json'),
    queueDir: path.join(userDataDir, 'queue-cache'),
    videoCacheDir: path.join(userDataDir, 'video-cache'),
    updatesDir: path.join(userDataDir, 'updates'),
    view: (name) => resolveInside(rendererDir, path.join(name, 'index.html'))
  });
}

module.exports = { resolveInside, isInside, createAppPaths };
