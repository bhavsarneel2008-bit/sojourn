$ErrorActionPreference = "Continue"
$ProgressPreference = "SilentlyContinue"
$Root = Split-Path -Parent $PSScriptRoot
$PidFile = Join-Path $Root ".sojourn-pids.json"

if (-not (Test-Path $PidFile)) {
    Write-Host "No .sojourn-pids.json found; nothing to stop."
    exit 0
}

$data = Get-Content -Path $PidFile -Raw | ConvertFrom-Json

$targets = @(
    @{ Pid = $data.backendPid; ExpectedName = $data.backendName; Label = "Backend"; RequireWorkspacePath = $true },
    @{ Pid = $data.frontendPid; ExpectedName = $data.frontendName; Label = "Frontend"; RequireWorkspacePath = $false }
)

foreach ($t in $targets) {
    if (-not $t.Pid) { continue }
    $proc = Get-Process -Id ([int]$t.Pid) -ErrorAction SilentlyContinue
    if (-not $proc) {
        Write-Host "$($t.Label) PID $($t.Pid) already exited."
        continue
    }

    if ($t.ExpectedName -and ($proc.ProcessName -ne $t.ExpectedName)) {
        Write-Warning "Skipping PID $($t.Pid): process name '$($proc.ProcessName)' does not match expected '$($t.ExpectedName)'."
        continue
    }

    if ($t.RequireWorkspacePath -and $proc.Path) {
        if (-not $proc.Path.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase)) {
            Write-Warning "Skipping PID $($t.Pid): executable '$($proc.Path)' is outside workspace '$Root'."
            continue
        }
    }

    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    $proc.WaitForExit(5000) | Out-Null
    Write-Host "Stopped $($t.Label) PID $($proc.Id)." -ForegroundColor Green
}

Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
