$puterStateFile = Join-Path $PSScriptRoot '.local\desktop-state.json'
if (Test-Path -LiteralPath $puterStateFile) {
    $puterState = Get-Content -LiteralPath $puterStateFile -Raw | ConvertFrom-Json
    $puterProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$($puterState.pid)"
    if ($puterProcess -and $puterProcess.CommandLine.Contains((Join-Path $PSScriptRoot 'desktop\main.cjs'))) {
        & taskkill.exe /PID $puterState.pid /T /F
    }
}
