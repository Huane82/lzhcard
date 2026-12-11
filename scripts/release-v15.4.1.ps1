# LZHCard v15.4.1 — 3D 大世界「體驗服開放＋正式服僅管理員測試」發布腳本
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Set-Location "D:\lzhcard"

Write-Host "`n=== [1/5] 驗證 Vite 建置 ===" -ForegroundColor Cyan
node "D:\lzhcard\node_modules\vite\bin\vite.js" build
if ($LASTEXITCODE -ne 0) { throw "Vite build 失敗" }

Write-Host "`n=== [2/5] 部署 Firebase 測試服 (Staging) ===" -ForegroundColor Cyan
cmd /c npx --yes firebase-tools hosting:channel:deploy staging --expires 30d --project flashcards-5f514 --non-interactive
if ($LASTEXITCODE -ne 0) { throw "Firebase Staging 部署失敗" }

Write-Host "`n=== [3/5] 依使用者授權部署 Firebase 正式服 (Production) ===" -ForegroundColor Cyan
cmd /c npx --yes firebase-tools deploy --only hosting --project flashcards-5f514 --non-interactive
if ($LASTEXITCODE -ne 0) { throw "Firebase Production 部署失敗" }

Write-Host "`n=== [4/5] 推送 GitHub main 與 staging 雙分支 ===" -ForegroundColor Cyan
git checkout main
git add -A
$st = git status --porcelain
if ($st) {
    git commit -m "feat(v15.4.1): restrict 3D Adventure World to Staging and Admin preview, hide all 3D entries from regular Production users across Web/Android/iOS/Windows"
}
git push -u origin main

git checkout -B staging
git merge --no-edit main
git push -u origin staging

git checkout main
git status -sb
git log -n 2 --oneline

Write-Host "`n=== [5/5] 確認測試服與正式服 HTTP 200 ===" -ForegroundColor Cyan
foreach ($u in @(
    "https://flashcards-5f514--staging-wbsphgxf.web.app/",
    "https://flashcards-5f514.web.app/"
)) {
    $resp = Invoke-WebRequest -Uri $u -Method Get -TimeoutSec 10 -UseBasicParsing
    $hasVer = $resp.Content -match "v15\.4\.1"
    Write-Host ("  [HTTP {0}] {1} (v15.4.1={2})" -f $resp.StatusCode, $u, $hasVer) -ForegroundColor Green
}
Write-Host "`n=== LZHCard v15.4.1 雙環境發布完成！ ===" -ForegroundColor Green
