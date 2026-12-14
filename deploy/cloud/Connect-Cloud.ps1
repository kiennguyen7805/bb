param(
    [Parameter(Mandatory=$true)][string]$CloudHost,
    [Parameter(Mandatory=$true)][string]$KeyFile,
    [string]$User = 'ubuntu'
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $KeyFile -PathType Leaf)) { throw 'SSH key file not found' }
Write-Host 'Keep this window open. After SSH connects, open http://127.0.0.1:19083/html5/'
Write-Host 'Stop your local game server first so port 19083 is available.'
& ssh -N -T -i $KeyFile -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -L '127.0.0.1:19083:127.0.0.1:19083' "$User@$CloudHost"
exit $LASTEXITCODE
