#!/usr/bin/env node
/**
 * Genera build/icon.ico multi-resolución (16, 24, 32, 48, 64, 128, 256 px)
 * a partir de assets/logo.png recortando automáticamente el exceso de margen
 * transparente para que el icono luzca grande y nítido en Windows.
 *
 * 100% Node.js nativo (fs + zlib), cero dependencias externas.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngRgba(buffer) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!buffer.subarray(0, 8).equals(sig)) {
    throw new Error('Invalid PNG signature');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  const idatChunks = [];

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const bitDepth = data[8];
      const colorType = data[9];
      const interlace = data[12];
      if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
        throw new Error(`Unsupported PNG format (depth=${bitDepth}, colorType=${colorType}, interlace=${interlace})`);
      }
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }

    offset += 12 + length;
  }

  const compressed = Buffer.concat(idatChunks);
  const inflated = zlib.inflateSync(compressed);
  const bpp = 4;
  const stride = width * bpp;
  const pixels = Buffer.alloc(width * height * bpp);

  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filterType = inflated[inPos++];
    const rowStart = y * stride;
    const prevRowStart = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const raw = inflated[inPos++];
      const left = x >= bpp ? pixels[rowStart + x - bpp] : 0;
      const up = y > 0 ? pixels[prevRowStart + x] : 0;
      const upLeft = y > 0 && x >= bpp ? pixels[prevRowStart + x - bpp] : 0;

      let val = raw;
      if (filterType === 1) val = (raw + left) & 0xff;
      else if (filterType === 2) val = (raw + up) & 0xff;
      else if (filterType === 3) val = (raw + ((left + up) >> 1)) & 0xff;
      else if (filterType === 4) val = (raw + paethPredictor(left, up, upLeft)) & 0xff;

      pixels[rowStart + x] = val;
    }
  }

  return { width, height, pixels };
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, pixels) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const rawData = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    rawData[y * (stride + 1)] = 0; // filter None
    pixels.copy(rawData, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(rawData, { level: 9 });
  return Buffer.concat([
    sig,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0))
  ]);
}

function cropToVisibleBounds({ width, height, pixels }, padRatio = 0.03) {
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = pixels[(y * width + x) * 4 + 3];
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (minX >= maxX || minY >= maxY) {
    return { width, height, pixels };
  }

  const contentSize = Math.max(maxX - minX + 1, maxY - minY + 1);
  const pad = Math.round(contentSize * padRatio);
  const finalSize = contentSize + pad * 2;
  const centerX = Math.round((minX + maxX) / 2);
  const centerY = Math.round((minY + maxY) / 2);
  const startX = centerX - Math.floor(finalSize / 2);
  const startY = centerY - Math.floor(finalSize / 2);

  const out = Buffer.alloc(finalSize * finalSize * 4);
  for (let y = 0; y < finalSize; y++) {
    const sy = startY + y;
    if (sy < 0 || sy >= height) continue;
    for (let x = 0; x < finalSize; x++) {
      const sx = startX + x;
      if (sx < 0 || sx >= width) continue;
      const srcIdx = (sy * width + sx) * 4;
      const dstIdx = (y * finalSize + x) * 4;
      out[dstIdx] = pixels[srcIdx];
      out[dstIdx + 1] = pixels[srcIdx + 1];
      out[dstIdx + 2] = pixels[srcIdx + 2];
      out[dstIdx + 3] = pixels[srcIdx + 3];
    }
  }

  return { width: finalSize, height: finalSize, pixels: out };
}

function resizeArea({ width: srcW, height: srcH, pixels: src }, targetSize) {
  const dst = Buffer.alloc(targetSize * targetSize * 4);
  const scaleX = srcW / targetSize;
  const scaleY = srcH / targetSize;

  for (let dy = 0; dy < targetSize; dy++) {
    const sy0 = dy * scaleY;
    const sy1 = (dy + 1) * scaleY;
    const yStart = Math.floor(sy0);
    const yEnd = Math.min(srcH - 1, Math.ceil(sy1 - 1e-6));

    for (let dx = 0; dx < targetSize; dx++) {
      const sx0 = dx * scaleX;
      const sx1 = (dx + 1) * scaleX;
      const xStart = Math.floor(sx0);
      const xEnd = Math.min(srcW - 1, Math.ceil(sx1 - 1e-6));

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      let weightSum = 0;

      for (let sy = yStart; sy <= yEnd; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        for (let sx = xStart; sx <= xEnd; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          const w = wx * wy;
          const idx = (sy * srcW + sx) * 4;
          const a = src[idx + 3] / 255;
          rSum += src[idx] * a * w;
          gSum += src[idx + 1] * a * w;
          bSum += src[idx + 2] * a * w;
          aSum += a * w;
          weightSum += w;
        }
      }

      const dstIdx = (dy * targetSize + dx) * 4;
      if (aSum > 1e-6 && weightSum > 0) {
        dst[dstIdx] = Math.min(255, Math.round(rSum / aSum));
        dst[dstIdx + 1] = Math.min(255, Math.round(gSum / aSum));
        dst[dstIdx + 2] = Math.min(255, Math.round(bSum / aSum));
        dst[dstIdx + 3] = Math.min(255, Math.round((aSum / weightSum) * 255));
      }
    }
  }

  return dst;
}

function buildIcoBuffer(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // 1 = ICO
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = Buffer.alloc(16 * entries.length);
  let dataOffset = 6 + 16 * entries.length;

  entries.forEach((entry, index) => {
    const pos = index * 16;
    dirEntries[pos] = entry.size >= 256 ? 0 : entry.size;
    dirEntries[pos + 1] = entry.size >= 256 ? 0 : entry.size;
    dirEntries[pos + 2] = 0;
    dirEntries[pos + 3] = 0;
    dirEntries.writeUInt16LE(1, pos + 4);  // color planes
    dirEntries.writeUInt16LE(32, pos + 6); // bits per pixel
    dirEntries.writeUInt32LE(entry.png.length, pos + 8);
    dirEntries.writeUInt32LE(dataOffset, pos + 12);
    dataOffset += entry.png.length;
  });

  return Buffer.concat([header, dirEntries, ...entries.map((e) => e.png)]);
}

function main() {
  const rootDir = path.resolve(__dirname, '..');
  const inputPath = path.join(rootDir, 'assets', 'logo.png');
  const outPath = path.join(rootDir, 'build', 'icon.ico');

  const rawPng = fs.readFileSync(inputPath);
  const decoded = decodePngRgba(rawPng);
  const cropped = cropToVisibleBounds(decoded, 0.03);

  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const entries = sizes.map((size) => {
    const resized = resizeArea(cropped, size);
    const png = encodePngRgba(size, size, resized);
    return { size, png };
  });

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const icoBuffer = buildIcoBuffer(entries);
  fs.writeFileSync(outPath, icoBuffer);
  console.log(`Generated ${outPath} (${icoBuffer.length} bytes, cropped source ${cropped.width}x${cropped.height})`);

  const faviconPath = path.join(rootDir, 'docs', 'favicon.png');
  if (fs.existsSync(path.dirname(faviconPath))) {
    const faviconPng = encodePngRgba(64, 64, resizeArea(cropped, 64));
    fs.writeFileSync(faviconPath, faviconPng);
    console.log(`Generated ${faviconPath} (${faviconPng.length} bytes)`);
  }
}

main();
