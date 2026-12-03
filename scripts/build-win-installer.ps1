#!/usr/bin/env pwsh
# Compila la aplicación Electron desempaquetada + Portable, empaqueta ScreenShot-Setup.exe con Inno Setup 6 y genera SHA256SUMS.txt
# Endurecido: no ejecuta comandos dinámicos desde variables de entorno arbitrarias.
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

$pkg = Get-Content -Raw -Path (Join-Path $RepoRoot 'package.json') | ConvertFrom-Json
$version = [string]$pkg.version
if ($version -notmatch '^\d+\.\d+\.\d+$') {
    throw "Versión inválida en package.json: '$version'"
}

Write-Host "==> 1/4 Generando build/icon.ico multi-resolución..." -ForegroundColor Cyan
node scripts/generate-ico.js

Write-Host "==> 2/4 Empaquetando binarios de aplicación con Electron Fuses activos..." -ForegroundColor Cyan
$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
pnpm exec electron-builder --win dir portable --publish never
if ($LASTEXITCODE -ne 0) {
    throw "electron-builder falló con código $LASTEXITCODE"
}

function Find-WindowsKitSigntool {
    $kitsRoot = Join-Path ${env:ProgramFiles(x86)} "Windows Kits\10\bin"
    if (-not (Test-Path -LiteralPath $kitsRoot)) { return $null }
    return Get-ChildItem -LiteralPath $kitsRoot -Filter "signtool.exe" -Recurse -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -match '\\x64\\signtool\.exe$' } |
        Sort-Object FullName -Descending |
        Select-Object -First 1 -ExpandProperty FullName
}

# Si existe certificado PFX explícito, firmar primero el ejecutable principal antes de empaquetar en Inno Setup
if ($env:WINDOWS_PFX_PATH -and $env:WINDOWS_PFX_PASSWORD -and (Test-Path -LiteralPath $env:WINDOWS_PFX_PATH -PathType Leaf)) {
    $signtoolPath = Find-WindowsKitSigntool
    if ($signtoolPath) {
        Write-Host "    Firmando ScreenShot.exe y ScreenShot-Portable.exe con Windows SDK signtool.exe..." -ForegroundColor Green
        & $signtoolPath sign /f $env:WINDOWS_PFX_PATH /p $env:WINDOWS_PFX_PASSWORD /tr "http://timestamp.digicert.com" /td sha256 /fd sha256 (Join-Path $RepoRoot "dist\win-unpacked\ScreenShot.exe")
        & $signtoolPath sign /f $env:WINDOWS_PFX_PATH /p $env:WINDOWS_PFX_PASSWORD /tr "http://timestamp.digicert.com" /td sha256 /fd sha256 (Join-Path $RepoRoot "dist\ScreenShot-Portable.exe")
    }
}

# Localizar compilador de Inno Setup 6 en rutas fijas confiables del sistema
$isccCandidates = @(
    "C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
    "C:\Program Files\Inno Setup 6\ISCC.exe",
    (Join-Path $env:LOCALAPPDATA "Programs\Inno Setup 6\ISCC.exe")
)
$isccPath = $isccCandidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1

if (-not $isccPath) {
    Write-Warning "ISCC.exe (Inno Setup 6) no está instalado en rutas estándar. Instálalo con: winget install JRSoftware.InnoSetup"
    Write-Warning "Se generó dist\win-unpacked y dist\ScreenShot-Portable.exe correctamente."
    exit 0
}

Write-Host "==> 3/4 Compilando instalador ScreenShot-Setup.exe con Inno Setup 6 ($isccPath)..." -ForegroundColor Cyan
& $isccPath "/DMyAppVersion=$version" (Join-Path $RepoRoot "build\installer.iss")
if ($LASTEXITCODE -ne 0) {
    throw "ISCC.exe falló con código $LASTEXITCODE"
}

if ($env:WINDOWS_PFX_PATH -and $env:WINDOWS_PFX_PASSWORD -and (Test-Path -LiteralPath $env:WINDOWS_PFX_PATH -PathType Leaf)) {
    $signtoolPath = Find-WindowsKitSigntool
    if ($signtoolPath) {
        Write-Host "    Aplicando firma Authenticode + Timestamp RFC 3161 a ScreenShot-Setup.exe..." -ForegroundColor Green
        & $signtoolPath sign /f $env:WINDOWS_PFX_PATH /p $env:WINDOWS_PFX_PASSWORD /tr "http://timestamp.digicert.com" /td sha256 /fd sha256 (Join-Path $RepoRoot "dist\ScreenShot-Setup.exe")
    }
}

Write-Host "==> 4/4 Calculando hashes SHA-256 en dist\SHA256SUMS.txt..." -ForegroundColor Cyan
$sumsPath = Join-Path $RepoRoot "dist\SHA256SUMS.txt"
$lines = @()
Get-ChildItem -Path (Join-Path $RepoRoot "dist") -Filter "ScreenShot-*.exe" -File | Sort-Object Name | ForEach-Object {
    $h = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $lines += "$h  $($_.Name)"
}
[System.IO.File]::WriteAllLines($sumsPath, $lines, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Generado $sumsPath`:" -ForegroundColor Green
$lines | ForEach-Object { Write-Host "  $_" }
