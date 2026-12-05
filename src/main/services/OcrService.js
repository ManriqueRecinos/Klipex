'use strict';

const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { normalizeOcrOutput } = require('./ocrResult');
const { LIMITS } = require('../config/constants');

// Script de PowerShell que usa el motor OCR nativo de Windows 10/11 y devuelve
// cada línea con sus palabras y cajas delimitadoras (en píxeles de la imagen).
const PS_SCRIPT = [
  'param([string]$ImgPath)',
  '$ErrorActionPreference = "Stop"',
  'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
  '$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]',
  '$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]',
  '$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime]',
  'function Await($WinRtTask, $ResultType) {',
  "  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0].MakeGenericMethod($ResultType)",
  '  $netTask = $asTask.Invoke($null, @($WinRtTask))',
  '  $netTask.Wait(-1) | Out-Null',
  '  return $netTask.Result',
  '}',
  '$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ImgPath)) ([Windows.Storage.StorageFile])',
  '$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])',
  '$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])',
  '$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])',
  '$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()',
  "if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language('en-US'))) }",
  "if (-not $engine) { throw 'No hay motor OCR disponible en Windows.' }",
  '$res = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])',
  '$lines = @()',
  'foreach ($l in $res.Lines) {',
  '  $words = @()',
  '  foreach ($w in $l.Words) { $r = $w.BoundingRect; $words += [pscustomobject]@{ t = $w.Text; x = $r.X; y = $r.Y; w = $r.Width; h = $r.Height } }',
  '  $lines += [pscustomobject]@{ t = $l.Text; w = $words }',
  '}',
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
  '[Console]::Out.Write((([pscustomobject]@{ lines = $lines }) | ConvertTo-Json -Depth 6 -Compress))'
].join('\r\n');

/**
 * Reconocimiento de texto. Devuelve líneas y palabras con coordenadas para que la
 * vista permita seleccionar solo el texto deseado; ya NO escribe todo el texto
 * en el portapapeles automáticamente.
 */
class OcrService {
  constructor({ fsImpl = require('fs'), platform = process.platform, tmpDir = os.tmpdir() } = {}) {
    Object.assign(this, { fs: fsImpl, platform, tmpDir });
  }

  isSupported() {
    return this.platform === 'win32';
  }

  async recognize(pngDataUrl) {
    if (!this.isSupported()) {
      throw new Error('OCR nativo disponible solo en Windows 10/11 por ahora.');
    }
    // Directorio privado y aleatorio: evita colisiones y ataques por nombre predecible.
    const workDir = await this.fs.promises.mkdtemp(path.join(this.tmpDir, 'klipex-ocr-'));
    const imgPath = path.join(workDir, 'image.png');
    const ps1Path = path.join(workDir, 'ocr.ps1');
    try {
      await this.fs.promises.writeFile(imgPath, Buffer.from(pngDataUrl.split(',')[1], 'base64'));
      await this.fs.promises.writeFile(ps1Path, `﻿${PS_SCRIPT}`, 'utf8');
      const stdout = await new Promise((resolve, reject) => {
        execFile(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1Path, imgPath],
          { timeout: LIMITS.maxOcrMillis, windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
          (err, out, stderr) => (err ? reject(new Error((stderr || err.message).trim())) : resolve(out))
        );
      });
      return normalizeOcrOutput(stdout);
    } finally {
      this.fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

module.exports = { OcrService };
