$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$FrontendDir = Join-Path $Root "frontend"

Write-Host "Starting Sojourn frontend on http://127.0.0.1:5173 ..." -ForegroundColor Cyan
& npm.cmd --prefix $FrontendDir run dev
