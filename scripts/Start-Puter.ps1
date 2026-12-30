param([switch]$Still,[switch]$Peek,[switch]$Wander,[switch]$Studio)
$puterRepo = Split-Path -Parent $PSScriptRoot
$puterElectron = Join-Path $puterRepo 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path -LiteralPath $puterElectron)) { throw 'Run npm install, then node node_modules/electron/install.js in this folder first.' }
$puterEntry = Join-Path $puterRepo 'desktop\main.cjs'
New-Item -ItemType Directory -Path (Join-Path $puterRepo '.local') -Force | Out-Null
$puterSavedNodeMode = $env:ELECTRON_RUN_AS_NODE
try {
    Remove-Item Env:\ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
    $puterArguments = @('"' + $puterEntry + '"')
    if ($Still) { $puterArguments += '--still' }
    if ($Wander) { $puterArguments += '--wander' }
    if ($Peek) { $puterArguments += '--peek' }
    if ($Studio) { $puterArguments += '--studio' }
    # The shortcut hides PowerShell. Passing Hidden to the interactive Electron
    # process also suppresses the first standard window (Avatar Studio).
    Start-Process -FilePath $puterElectron -ArgumentList $puterArguments -WorkingDirectory $puterRepo -WindowStyle Normal -RedirectStandardOutput (Join-Path $puterRepo '.local\desktop.log') -RedirectStandardError (Join-Path $puterRepo '.local\desktop-error.log')
} finally {
    if ($null -ne $puterSavedNodeMode) { $env:ELECTRON_RUN_AS_NODE = $puterSavedNodeMode }
}
