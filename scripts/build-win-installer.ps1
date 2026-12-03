#!/usr/bin/env pwsh
# Compila la aplicación Electron desempaquetada + Portable, empaqueta ScreenShot-Setup.exe con Inno Setup 6 y genera SHA256SUMS.txt
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

$pkg = Get-Content -Raw -Path (Join-Path $RepoRoot 'package.json') | ConvertFrom-Json
$version = $pkg.version

Write-Host "==> 1/4 Generando build/icon.ico multi-resolución..." -ForegroundColor Cyan
node scripts/generate-ico.js

Write-Host "==> 2/4 Empaquetando binarios de aplicación (win-unpacked + ScreenShot-Portable.exe)..." -ForegroundColor Cyan
$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
pnpm exec electron-builder --win dir portable --publish never
if ($LASTEXITCODE -ne 0) {
    throw "electron-builder falló con código $LASTEXITCODE"
}

# Localizar compilador de Inno Setup 6 (ISCC.exe)
$isccCandidates = @(
    "C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
    "C:\Program Files\Inno Setup 6\ISCC.exe",
    (Join-Path $env:LOCALAPPDATA "Programs\Inno Setup 6\ISCC.exe")
)
$isccCmd = Get-Command ISCC.exe -ErrorAction SilentlyContinue
if ($isccCmd) {
    $isccPath = $isccCmd.Source
} else {
    $isccPath = $isccCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}

if (-not $isccPath) {
    Write-Warning "ISCC.exe (Inno Setup 6) no está instalado en esta máquina local. Instálalo con: winget install JRSoftware.InnoSetup"
    Write-Warning "Se generó dist\win-unpacked y dist\ScreenShot-Portable.exe correctamente."
    exit 0
}

Write-Host "==> 3/4 Compilando instalador ScreenShot-Setup.exe con Inno Setup 6 ($isccPath)..." -ForegroundColor Cyan
$isccArgs = @("/DMyAppVersion=$version")

# Paso opcional de firma digital si se define SIGNTOOL_COMMAND en el entorno
if ($env:SIGNTOOL_COMMAND) {
    Write-Host "    Firma digital habilitada mediante SIGNTOOL_COMMAND" -ForegroundColor Green
    $isccArgs += "/S`"customsign=$env:SIGNTOOL_COMMAND`""
    $isccArgs += "/DSignToolCmd=1"
}

$isccArgs += (Join-Path $RepoRoot "build\installer.iss")
& $isccPath @isccArgs
if ($LASTEXITCODE -ne 0) {
    throw "ISCC.exe falló con código $LASTEXITCODE"
}

# Si se definió certificado PFX en Base64 (ej. CI), firmar también el instalador resultante con sello de tiempo
if ($env:WINDOWS_PFX_PATH -and $env:WINDOWS_PFX_PASSWORD) {
    $signtool = Get-Command signtool.exe -ErrorAction SilentlyContinue
    if ($signtool) {
        Write-Host "    Aplicando firma Authenticode + Timestamp RFC 3161 a ScreenShot-Setup.exe..." -ForegroundColor Green
        & $signtool.Source sign /f $env:WINDOWS_PFX_PATH /p $env:WINDOWS_PFX_PASSWORD /tr "http://timestamp.digicert.com" /td sha256 /fd sha256 (Join-Path $RepoRoot "dist\ScreenShot-Setup.exe")
    }
}

Write-Host "==> 4/4 Calculando hashes SHA-256 en dist\SHA256SUMS.txt..." -ForegroundColor Cyan
$sumsPath = Join-Path $RepoRoot "dist\SHA256SUMS.txt"
$lines = @()
Get-ChildItem -Path (Join-Path $RepoRoot "dist") -Filter "ScreenShot-*.exe" -File | Sort-Object Name | ForEach-Object {
    $h = (Get-FileHash -Path $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $lines += "$h  $($_.Name)"
}
[System.IO.File]::WriteAllLines($sumsPath, $lines, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Generado $sumsPath`:" -ForegroundColor Green
$lines | ForEach-Object { Write-Host "  $_" }
