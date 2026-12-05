# AGY Context one-liner installer / updater for Windows (PowerShell 5.1+ / 7+)
# Usage: irm https://raw.githubusercontent.com/moxi9997/agy-context/main/scripts/install.ps1 | iex
$ErrorActionPreference = 'Stop'

# Ensure TLS 1.2 is enabled on Windows PowerShell 5.1 (GitHub requires TLS 1.2+)
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch {}

$Repo = 'moxi9997/agy-context'
$PluginsDir = Join-Path $env:USERPROFILE '.gemini\config\plugins'
$TargetDir = Join-Path $PluginsDir 'agy-context'
$ManifestUrl = "https://github.com/$Repo/releases/latest/download/manifest.json"

Write-Host '==> AGY Context Installer (Windows)' -ForegroundColor Cyan

$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("agy-context-install-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null

try {
  Write-Host '1/4 Fetching latest release manifest...'
  $Manifest = Invoke-RestMethod -Uri $ManifestUrl -UseBasicParsing
  $Version = $Manifest.version
  $ZipUrl = $Manifest.zip_url
  $ExpectedSha = ($Manifest.zip_sha256).ToLower()

  Write-Host "2/4 Downloading AGY Context v$Version..."
  $ZipPath = Join-Path $TmpDir 'agy-context.zip'
  Invoke-WebRequest -Uri $ZipUrl -OutFile $ZipPath -UseBasicParsing

  Write-Host '3/4 Verifying SHA-256 checksum...'
  $ActualSha = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLower()
  if ($ActualSha -ne $ExpectedSha) {
    throw "SHA-256 mismatch! Expected $ExpectedSha, got $ActualSha"
  }
  Write-Host "    SHA-256 OK ($($ActualSha.Substring(0, 16))...)" -ForegroundColor Green

  Write-Host "4/4 Installing to $TargetDir..."
  New-Item -ItemType Directory -Force -Path $PluginsDir | Out-Null
  try {
    Expand-Archive -Path $ZipPath -DestinationPath $PluginsDir -Force
  } catch {
    throw "Failed to extract into $TargetDir (a file may be locked by a running Antigravity session). Disable 'AGY Context' in Plugins or close the sidecar panel, then retry. Details: $($_.Exception.Message)"
  }

  $NodeCmd = Get-Command node -ErrorAction SilentlyContinue
  $NodeVer = if ($NodeCmd) { (& node -v).Trim() } else { '(not found)' }
  $NodeOk = $false
  if ($NodeVer -match '^v(\d+)\.(\d+)') {
    $Maj = [int]$Matches[1]
    $Min = [int]$Matches[2]
    $NodeOk = ($Maj -gt 22) -or ($Maj -eq 22 -and $Min -ge 5)
  }

  Write-Host ''
  Write-Host "Installed AGY Context v$Version successfully!" -ForegroundColor Green
  Write-Host "  Plugin path : $TargetDir"
  Write-Host "  System Node : $NodeVer"
  if (-not $NodeOk) {
    Write-Host '  [Note] Sidecar panel works out of the box using Antigravity bundled Node.' -ForegroundColor Yellow
    Write-Host '         For the left-sidebar global dashboard (AGY Context MCP App), install Node.js >= 22.5 (Node 24 LTS recommended).' -ForegroundColor Yellow
  }
  Write-Host ''
  Write-Host "Next step: Open Antigravity -> Customizations / Plugins -> Enable (or toggle off/on) 'AGY Context'."
} finally {
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $TmpDir
}
