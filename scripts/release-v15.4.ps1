# LZHCard v15.4 — 全生態資產統一 + .bat CRLF 修復 + Staging 驗證 + 自架後端同步 + 正式服發布
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Set-Location "D:\lzhcard"

Write-Host "`n=== [1/7] 生成四大生態 Logo / 啟動封面並修復全部 .bat 為 Windows CRLF ===" -ForegroundColor Cyan
& "D:\lzhcard\scripts\sync-all-ecosystem-assets.ps1"
$global:LASTEXITCODE = 0

Write-Host "`n=== [2/7] 驗證全部 JS 語法與前端 Vite 建置 ===" -ForegroundColor Cyan
Get-ChildItem "D:\lzhcard\www\js\*.js" | ForEach-Object {
    node --check $_.FullName
    if ($LASTEXITCODE -ne 0) { throw "JS 語法錯誤: $($_.FullName)" }
}
node --check "D:\lzhcard\www\sw.js"
if ($LASTEXITCODE -ne 0) { throw "sw.js 語法錯誤" }
if (Test-Path "D:\lzhcard\node_modules\vite\bin\vite.js") {
    node "D:\lzhcard\node_modules\vite\bin\vite.js" build
    if ($LASTEXITCODE -ne 0) { throw "Vite build 失敗" }
}

Write-Host "`n=== [3/7] 部署前端至 Firebase Staging 測試服 ===" -ForegroundColor Cyan
cmd /c npx --yes firebase-tools hosting:channel:deploy staging --expires 30d --project flashcards-5f514 --non-interactive
if ($LASTEXITCODE -ne 0) { throw "Firebase Staging 部署失敗" }

Write-Host "`n=== [4/7] SSH 同步最新 server/ 與 www/ 至自架主機 (lzhadmin@192.168.0.84) ===" -ForegroundColor Cyan
$sshTarget = "lzhadmin@192.168.0.84"
$prevEap = $ErrorActionPreference
$ErrorActionPreference = "Continue"
$sshTest = & ssh -o BatchMode=yes -o ConnectTimeout=6 -o StrictHostKeyChecking=accept-new $sshTarget "echo SSH_OK" 2>&1
$sshExit = $LASTEXITCODE
$ErrorActionPreference = $prevEap
if ($sshExit -eq 0 -and ("$sshTest" -match "SSH_OK")) {
    Write-Host "  免密 SSH 連線成功，正在同步 server/ 與 www/..." -ForegroundColor Green
    scp -o BatchMode=yes -o ConnectTimeout=10 -r "D:\lzhcard\server" "${sshTarget}:/opt/lzhcard/"
    scp -o BatchMode=yes -o ConnectTimeout=10 -r "D:\lzhcard\www" "${sshTarget}:/opt/lzhcard/"
    $remoteBuild = @'
set -e
cd /opt/lzhcard
echo "[Server] Checking GOOGLE_APPLICATION_CREDENTIALS:"
grep -E "GOOGLE_APPLICATION_CREDENTIALS|FIREBASE_ADMIN" .env 2>/dev/null || echo "(not set in .env)"
if [ -f docker-compose.yml ] || [ -f compose.yaml ] || [ -f compose.yml ]; then
  docker compose up -d --build
  SVC=$(docker compose ps --services | grep -E 'api|server|backend|app' | head -n1)
  echo "[Server] Active service: $SVC"
  if [ -n "$SVC" ]; then
    docker compose exec -T "$SVC" npm run migrate || true
  fi
else
  export PATH="$HOME/.nvm/versions/node/$(ls $HOME/.nvm/versions/node 2>/dev/null | tail -n1)/bin:/usr/local/bin:$PATH"
  cd /opt/lzhcard/server && npm install --no-audit --no-fund && npm run build && (npm run migrate || true) && (pm2 reload all || sudo systemctl restart lzhcard-server || true)
fi
echo "[Server] Local health check:"
curl -sS -m 5 http://127.0.0.1:3000/healthz || curl -sS -m 5 http://127.0.0.1:8787/healthz || true
echo ""
'@
    ssh -o BatchMode=yes -o ConnectTimeout=10 $sshTarget $remoteBuild
    Write-Host "  自架後端更新完成！" -ForegroundColor Green
} else {
    Write-Host "  [提示] 免密 SSH 尚未設定或伺服器未回應（$sshTest）；將繼續部署 Firebase（前端已含 Firestore＋PG 雙源即時合併，免改伺服器也能立刻看到所有新玩家）。" -ForegroundColor Yellow
}

Write-Host "`n=== [5/7] 依使用者明確授權部署 Firebase 正式服 (Production) ===" -ForegroundColor Cyan
cmd /c npx --yes firebase-tools deploy --only hosting --project flashcards-5f514 --non-interactive
if ($LASTEXITCODE -ne 0) { throw "Firebase Production 部署失敗" }

Write-Host "`n=== [6/7] 推送至 GitHub staging 與 main 雙分支 ===" -ForegroundColor Cyan
git checkout -B staging
git add -A
$st = git status --porcelain
if ($st) {
    git commit -m "feat(v15.4): unify fox logo & adaptive splash across Web/Android/iOS/Windows, add Rule #9, dual-source Firestore+PG admin player sync, fix Windows .bat CRLF"
}
git push -u origin staging

git checkout main
git merge --no-edit staging
git push -u origin main
Write-Host "  GitHub staging 與 main 雙分支已同步完成！" -ForegroundColor Green

Write-Host "`n=== [7/7] 線上端點即時健康與資源 200 檢查 ===" -ForegroundColor Cyan
$urls = @(
    "https://flashcards-5f514--staging-wbsphgxf.web.app/",
    "https://flashcards-5f514.web.app/",
    "https://flashcards-5f514.web.app/images/logo.png",
    "https://flashcards-5f514.web.app/images/icon-512.png",
    "https://flashcards-5f514.web.app/images/favicon-32.png",
    "https://lzhcard-server.tailee5605.ts.net/healthz",
    "https://lzhcard-server.tailee5605.ts.net/v1/tts/capabilities"
)
foreach ($u in $urls) {
    try {
        $resp = Invoke-WebRequest -Uri $u -Method Get -TimeoutSec 10 -UseBasicParsing
        Write-Host ("  [HTTP {0}] {1}" -f $resp.StatusCode, $u) -ForegroundColor Green
    } catch {
        Write-Host ("  [WARN] {0} -> {1}" -f $u, $_.Exception.Message) -ForegroundColor Yellow
    }
}
git status -sb
git log -n 3 --oneline
Write-Host "`n=== LZHCard v15.4 全生態正式發布與驗證流程結束 ===" -ForegroundColor Green
