[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Set-Location D:\lzhcard

Write-Host "=== [1/5] Vite Build Check ===" -ForegroundColor Cyan
node "D:\lzhcard\node_modules\vite\bin\vite.js" build
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Vite build failed!" -ForegroundColor Red
    exit 1
}

Write-Host "`n=== [2/5] Firebase Hosting Staging Preview Channel ===" -ForegroundColor Yellow
cmd /c "firebase hosting:channel:deploy staging --expires 30d"

Write-Host "`n=== [3/5] Firebase Hosting Production Deploy ===" -ForegroundColor Green
cmd /c "firebase deploy --only hosting"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[WARN] Firebase production deploy exited with $LASTEXITCODE" -ForegroundColor Yellow
}

Write-Host "`n=== [4/5] Cloudflare Worker Deploy ===" -ForegroundColor Cyan
Push-Location "D:\lzhcard\cloudflare-worker"
cmd /c "npx wrangler deploy"
Pop-Location

Write-Host "`n=== [5/5] Git Commit & Push to GitHub main ===" -ForegroundColor Cyan
git add -A
git status --short
git commit -m "fix(v15.1): resolve live browser audit findings (zero audio 404, clean home dock, Paimon tease hold, desktop bar spacing, v15.1 badge)"
git push -u origin main

Write-Host "`n=== ALL CLOUD DEPLOY STEPS COMPLETED ===" -ForegroundColor Green
