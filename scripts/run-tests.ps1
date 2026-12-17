$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$Root = Split-Path -Parent $PSScriptRoot
$Python = Join-Path $Root ".venv\Scripts\python.exe"
$FrontendDir = Join-Path $Root "frontend"

Set-Location $Root

Write-Host "==> 1. Running Backend pytest suite..." -ForegroundColor Cyan
& $Python -m pytest backend\tests -v
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> 2. Running Frontend Vitest suite..." -ForegroundColor Cyan
& npm.cmd --prefix $FrontendDir test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> 3. Running Frontend TypeScript & Vite build..." -ForegroundColor Cyan
& npm.cmd --prefix $FrontendDir run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> 4. Running Frontend npm audit..." -ForegroundColor Cyan
& npm.cmd --prefix $FrontendDir audit
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "All Windows-native checks PASSED." -ForegroundColor Green
