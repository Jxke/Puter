param([switch]$Launch)
$puterRepo = Split-Path -Parent $PSScriptRoot
$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Platform -ne 'Win32NT') { throw 'Puter requires Windows.' }
$node = Get-Command node -ErrorAction Stop
$version = [version]((& $node.Source --version).TrimStart('v'))
if ($version -lt [version]'22.12') { throw 'Install Node.js 22.12 or newer first.' }
Push-Location $puterRepo
try {
    npm.cmd ci
    if ($LASTEXITCODE) { throw 'Dependency installation failed.' }
    if (!(Test-Path 'node_modules/electron/dist/electron.exe')) {
        node node_modules/electron/install.js
        if ($LASTEXITCODE) { throw 'Electron installation failed.' }
    }
    & .\scripts\Create-Puter-Desktop-Shortcut.ps1
    if ($Launch) { & .\scripts\Start-Puter.ps1 }
} finally { Pop-Location }
