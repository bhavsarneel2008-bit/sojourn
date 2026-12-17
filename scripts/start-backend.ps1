$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Python = Join-Path $Root ".venv\Scripts\python.exe"
if (-not (Test-Path $Python)) {
    throw "Virtual environment not found at $Python"
}

Set-Location $Root
Write-Host "Starting Sojourn backend on http://127.0.0.1:8001 (Local Moto DynamoDB + Cedar + Auto-Expiry)..." -ForegroundColor Yellow
& $Python -m uvicorn backend.local_server:app --host 127.0.0.1 --port 8001
