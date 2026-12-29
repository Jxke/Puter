$puterRepo = Split-Path -Parent $PSScriptRoot
$ErrorActionPreference = 'Stop'
$puterRoot = $puterRepo
$puterLauncher = Join-Path $puterRoot 'scripts\Start-Puter.ps1'
$puterIcon = Join-Path $puterRoot 'public\puter-app.ico'
$puterDesktop = [Environment]::GetFolderPath('Desktop')
$puterLinkPath = Join-Path $puterDesktop 'Puter.lnk'

if (-not (Test-Path -LiteralPath $puterLauncher)) { throw "Puter launcher not found: $puterLauncher" }
if (-not (Test-Path -LiteralPath $puterIcon)) { throw "Puter icon not found: $puterIcon" }

$puterPowerShell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$puterShell = New-Object -ComObject WScript.Shell
$puterShortcut = $puterShell.CreateShortcut($puterLinkPath)
$puterShortcut.TargetPath = $puterPowerShell
$puterShortcut.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$puterLauncher`""
$puterShortcut.WorkingDirectory = $puterRoot
$puterShortcut.IconLocation = "$puterIcon,0"
$puterShortcut.Description = 'Start the Puter desktop pet and allowance panel'
$puterShortcut.Save()

Write-Output "Created $puterLinkPath"
