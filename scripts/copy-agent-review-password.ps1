$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$path=Join-Path $root '.agent-dev/credentials.dpapi'
$encrypted=(Get-Content -LiteralPath $path -Raw).Trim()
$secure=ConvertTo-SecureString $encrypted
$fixture=([Net.NetworkCredential]::new('', $secure).Password | ConvertFrom-Json)
Set-Clipboard -Value $fixture.credentials.password
Write-Output 'Synthetic review password copied privately. Sign in at http://127.0.0.1:5181/login as agent-admin@example.invalid or agent-regional@example.invalid. Do not paste it into chat.'
$fixture=$null
$secure=$null