$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $projectRoot "app\main.py"))) {
    $projectRoot = $PSScriptRoot
}
Set-Location -Path $projectRoot

Write-Host "=== Starting Orvyn AI Operations Agent ===" -ForegroundColor Cyan

$ollamaRunning = $false
try {
    $resp = Invoke-WebRequest -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 2 -UseBasicParsing
    if ($resp.StatusCode -eq 200) { $ollamaRunning = $true }
} catch {
    $ollamaRunning = $false
}

if (-not $ollamaRunning) {
    Write-Host "Ollama not detected — attempting 'ollama serve' in background..." -ForegroundColor Yellow
    if (Get-Command ollama -ErrorAction SilentlyContinue) {
        Start-Process -FilePath "ollama" -ArgumentList "serve" -WindowStyle Minimized
        Start-Sleep -Seconds 3
    } else {
        Write-Host "Ollama CLI not found; app will fall back to Gemini or MockProvider." -ForegroundColor DarkYellow
    }
} else {
    Write-Host "Ollama is online." -ForegroundColor Green
}

$pythonExe = if (Test-Path (Join-Path $projectRoot ".venv\Scripts\python.exe")) {
    Join-Path $projectRoot ".venv\Scripts\python.exe"
} else {
    "python"
}

Write-Host "Starting FastAPI backend at http://127.0.0.1:8000 ..." -ForegroundColor Green
& $pythonExe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
