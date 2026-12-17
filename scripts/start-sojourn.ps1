$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$Root = Split-Path -Parent $PSScriptRoot
$Python = Join-Path $Root ".venv\Scripts\python.exe"
$ViteBin = Join-Path $Root "frontend\node_modules\vite\bin\vite.js"
$FrontendDir = Join-Path $Root "frontend"
$PidFile = Join-Path $Root ".sojourn-pids.json"

$BackendPort = if ($env:SOJOURN_BACKEND_PORT) { [int]$env:SOJOURN_BACKEND_PORT } else { 8001 }
$FrontendPort = if ($env:SOJOURN_FRONTEND_PORT) { [int]$env:SOJOURN_FRONTEND_PORT } else { 5173 }

$BackendOutLog = Join-Path $Root ".sojourn-backend.out.log"
$BackendErrLog = Join-Path $Root ".sojourn-backend.err.log"
$FrontendOutLog = Join-Path $Root ".sojourn-frontend.out.log"
$FrontendErrLog = Join-Path $Root ".sojourn-frontend.err.log"

if (-not (Test-Path $Python)) {
    throw "Virtual environment Python not found at $Python"
}
if (-not (Test-Path $ViteBin)) {
    throw "Vite binary not found at $ViteBin. Run 'npm.cmd --prefix frontend install' first."
}

if (Test-Path $PidFile) {
    Write-Host "Existing .sojourn-pids.json found; stopping previous managed processes..."
    & (Join-Path $PSScriptRoot "stop-sojourn.ps1")
}

$backendProc = $null
$frontendProc = $null

function Cleanup-OnFailure {
    foreach ($p in @($frontendProc, $backendProc)) {
        if ($p -and -not $p.HasExited) {
            Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
        }
    }
    Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
}

try {
    $backendProc = Start-Process -FilePath $Python `
        -ArgumentList "-m", "uvicorn", "backend.local_server:app", "--host", "127.0.0.1", "--port", "$BackendPort" `
        -WorkingDirectory $Root `
        -RedirectStandardOutput $BackendOutLog `
        -RedirectStandardError $BackendErrLog `
        -PassThru `
        -WindowStyle Hidden

    $frontendProc = Start-Process -FilePath "node.exe" `
        -ArgumentList "`"$ViteBin`"", "--host", "127.0.0.1", "--port", "$FrontendPort" `
        -WorkingDirectory $FrontendDir `
        -RedirectStandardOutput $FrontendOutLog `
        -RedirectStandardError $FrontendErrLog `
        -PassThru `
        -WindowStyle Hidden

    @{
        workspace    = $Root
        startedAt    = (Get-Date).ToString("o")
        backendPid   = $backendProc.Id
        backendName  = $backendProc.ProcessName
        frontendPid  = $frontendProc.Id
        frontendName = $frontendProc.ProcessName
        logs         = @{
            backendOut  = $BackendOutLog
            backendErr  = $BackendErrLog
            frontendOut = $FrontendOutLog
            frontendErr = $FrontendErrLog
        }
    } | ConvertTo-Json -Depth 3 | Set-Content -Path $PidFile -Encoding UTF8

    # Hard 30-second deadline for backend readiness
    $backendDeadline = [DateTime]::UtcNow.AddSeconds(30)
    $healthy = $false
    while ([DateTime]::UtcNow -lt $backendDeadline) {
        if ($backendProc.HasExited) {
            throw "Backend exited early with code $($backendProc.ExitCode). See $BackendErrLog"
        }
        try {
            $resp = Invoke-RestMethod -Uri "http://127.0.0.1:$BackendPort/health" -TimeoutSec 2
            if ($resp.status -eq "ok") {
                $healthy = $true
                break
            }
        } catch {
            Start-Sleep -Milliseconds 300
        }
    }
    if (-not $healthy) {
        throw "Backend failed readiness check within 30s on http://127.0.0.1:$BackendPort/health. See $BackendErrLog"
    }

    # Hard 30-second deadline for frontend readiness
    $frontendDeadline = [DateTime]::UtcNow.AddSeconds(30)
    $uiReady = $false
    while ([DateTime]::UtcNow -lt $frontendDeadline) {
        if ($frontendProc.HasExited) {
            throw "Frontend exited early with code $($frontendProc.ExitCode). See $FrontendErrLog"
        }
        try {
            $res = Invoke-WebRequest -Uri "http://127.0.0.1:$FrontendPort/" -UseBasicParsing -TimeoutSec 2
            if ($res.StatusCode -eq 200) {
                $uiReady = $true
                break
            }
        } catch {
            Start-Sleep -Milliseconds 300
        }
    }
    if (-not $uiReady) {
        throw "Frontend failed readiness check within 30s on http://127.0.0.1:$FrontendPort/. See $FrontendErrLog"
    }

    Write-Host "Sojourn is running locally (Windows-native mode):" -ForegroundColor Green
    Write-Host "  Frontend UI : http://127.0.0.1:$FrontendPort"
    Write-Host "  Backend API : http://127.0.0.1:$BackendPort"
    Write-Host "  PIDs saved  : $PidFile"
    Write-Host "  Logs        : $Root\.sojourn-*.log"
    Write-Host "  Stop command: .\scripts\stop-sojourn.cmd"
} catch {
    Cleanup-OnFailure
    throw
}
