param([switch]$Still,[switch]$Peek,[switch]$Wander)
$puterElectron = Join-Path $PSScriptRoot 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path -LiteralPath $puterElectron)) { throw 'Run npm install, then node node_modules/electron/install.js in this folder first.' }
$puterEntry = Join-Path $PSScriptRoot 'desktop\main.cjs'
New-Item -ItemType Directory -Path (Join-Path $PSScriptRoot '.local') -Force | Out-Null
$puterSavedNodeMode = $env:ELECTRON_RUN_AS_NODE
try {
    Remove-Item Env:\ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
    $puterArguments = @('"' + $puterEntry + '"')
    if ($Still) { $puterArguments += '--still' }
    if ($Wander) { $puterArguments += '--wander' }
    if ($Peek) { $puterArguments += '--peek' }
    Start-Process -FilePath $puterElectron -ArgumentList $puterArguments -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot '.local\desktop.log') -RedirectStandardError (Join-Path $PSScriptRoot '.local\desktop-error.log')
} finally {
    if ($null -ne $puterSavedNodeMode) { $env:ELECTRON_RUN_AS_NODE = $puterSavedNodeMode }
}
