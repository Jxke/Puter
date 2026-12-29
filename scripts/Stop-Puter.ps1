$puterRepo = Split-Path -Parent $PSScriptRoot
$puterStateFile = Join-Path $puterRepo '.local\desktop-state.json'
if (Test-Path -LiteralPath $puterStateFile) {
    $puterState = Get-Content -LiteralPath $puterStateFile -Raw | ConvertFrom-Json
    $puterProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$($puterState.pid)"
    if ($puterProcess -and $puterProcess.CommandLine.Contains((Join-Path $puterRepo 'desktop\main.cjs'))) {
        & taskkill.exe /PID $puterState.pid /T /F
    }
}
