[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Set-Location D:\lzhcard

Write-Host "=== [1/2] Vite Build Check ===" -ForegroundColor Cyan
node "D:\lzhcard\node_modules\vite\bin\vite.js" build
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Vite build failed!" -ForegroundColor Red
    exit 1
}

Write-Host "`n=== [2/2] Deploy ONLY to Firebase Staging Preview Channel (NO Production Changes) ===" -ForegroundColor Yellow
cmd /c "firebase hosting:channel:deploy staging --expires 30d"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Firebase Staging deploy failed!" -ForegroundColor Red
    exit 1
}

Write-Host "`n=== STAGING DEPLOY COMPLETED (PRODUCTION UNTOUCHED) ===" -ForegroundColor Green
