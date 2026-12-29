$puterRepo = Split-Path -Parent $PSScriptRoot
$moteCode = Get-Content -LiteralPath (Join-Path $puterRepo '.local\pairing-code') -Raw
Write-Host "Puter pairing code (keep private):`n$moteCode"
Set-Clipboard -Value $moteCode.Trim()
Write-Host 'Copied to clipboard. Paste it into Puter on this device or your phone.'
