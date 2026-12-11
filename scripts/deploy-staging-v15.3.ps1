# LZHCard v15.3 — 測試服專屬部署與獨立 staging 分支推送腳本（嚴禁更動 main 或正式服）
$ErrorActionPreference = "Stop"
Set-Location "D:\lzhcard"

Write-Host "=== [1/4] 驗證 server/src/routes/tts.ts TypeScript 型別 ===" -ForegroundColor Cyan
if (Test-Path "D:\lzhcard\server\node_modules\typescript\bin\tsc") {
    node "D:\lzhcard\server\node_modules\typescript\bin\tsc" --noEmit -p "D:\lzhcard\server\tsconfig.json"
    if ($LASTEXITCODE -ne 0) { throw "Server TypeScript 編譯檢查失敗" }
    Write-Host "Server TypeScript 檢查通過 (0 errors)" -ForegroundColor Green
} else {
    Write-Host "本機未安裝 server/node_modules，略過本機 tsc（將於伺服器 build 時編譯）" -ForegroundColor Yellow
}

Write-Host "=== [2/4] 驗證前端全部 JS 語法 ===" -ForegroundColor Cyan
Get-ChildItem "D:\lzhcard\www\js\*.js" | ForEach-Object {
    node --check $_.FullName
    if ($LASTEXITCODE -ne 0) { throw "JS 語法錯誤: $($_.FullName)" }
}
node --check "D:\lzhcard\www\sw.js"
if ($LASTEXITCODE -ne 0) { throw "sw.js 語法錯誤" }
Write-Host "全部前端 JS 語法檢查通過 (0 errors)" -ForegroundColor Green

Write-Host "=== [3/4] 部署前端至 Firebase Staging 測試服（絕不上正式服） ===" -ForegroundColor Cyan
cmd /c npx --yes firebase-tools hosting:channel:deploy staging --expires 30d --project flashcards-5f514 --non-interactive
if ($LASTEXITCODE -ne 0) { throw "Firebase Staging 部署失敗" }

Write-Host "=== [4/4] 推送至獨立 staging 分支（絕不更動 main 分支） ===" -ForegroundColor Cyan
$curBranch = (git rev-parse --abbrev-ref HEAD).Trim()
Write-Host "目前分支: $curBranch"
git checkout -B staging
git add -A
$status = git status --porcelain
if ($status) {
    git commit -m "feat(v15.3): draggable collapsible in-app translate ball, full iOS companion widgets/Live Activity/Control Center sync, multi-voice/GPT-SoVITS & admin private roster, 3D world landscape/joystick/jump/climb/GLB humanoid"
} else {
    Write-Host "工作樹無額外變更需要 commit"
}
git push -u origin staging --force-with-lease
if ($LASTEXITCODE -ne 0) {
    git push -u origin staging
}
Write-Host "=== 完成！Staging 測試服與 origin/staging 分支已更新（main 與正式服維持不動） ===" -ForegroundColor Green
git status -sb
git log -n 2 --oneline
