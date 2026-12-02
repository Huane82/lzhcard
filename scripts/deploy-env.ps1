param(
    [ValidateSet('staging', 'prod')]
    [string]$Env = 'staging',
    [string]$ServerHost = 'lzhadmin@192.168.0.84'
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Set-Location D:\lzhcard

$isStaging = ($Env -eq 'staging')
$remoteDir = if ($isStaging) { '/opt/lzhcard-staging' } else { '/opt/lzhcard' }

Write-Host "==========================================================" -ForegroundColor Cyan
if ($isStaging) {
    Write-Host "  🧪 LZHCard 部署至【測試服 Staging】" -ForegroundColor Yellow
} else {
    Write-Host "  🚀 LZHCard 部署至【正式服 Production】" -ForegroundColor Green
}
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. 本地前端建置檢查
Write-Host "`n[1/5] 驗證前端 Vite 建置..." -ForegroundColor Cyan
node "D:\lzhcard\node_modules\vite\bin\vite.js" build
if ($LASTEXITCODE -ne 0) {
    Write-Host "[錯誤] Vite 建置失敗，已中止部署！" -ForegroundColor Red
    exit 1
}

# 2. Firebase Hosting 部署（測試服走獨立 Preview Channel 'staging'，正式服走 Live）
Write-Host "`n[2/5] 部署 Firebase Hosting..." -ForegroundColor Cyan
if ($isStaging) {
    cmd /c "firebase hosting:channel:deploy staging --expires 30d"
} else {
    cmd /c "firebase deploy --only hosting"
}

# 3. 同步 www 與 server 到自架 Ubuntu 伺服器（同時更新前端與後端，解決 tailee5605.ts.net 不同步問題）
Write-Host "`n[3/5] 同步 www 與 server 至自架伺服器 ($ServerHost : $remoteDir)..." -ForegroundColor Cyan
ssh $ServerHost "mkdir -p $remoteDir"
scp -r "D:\lzhcard\www" "${ServerHost}:${remoteDir}/"
scp -r "D:\lzhcard\server" "${ServerHost}:${remoteDir}/"

if ($LASTEXITCODE -eq 0) {
    Write-Host "`n[4/5] 重建後端容器並執行資料庫遷移..." -ForegroundColor Cyan
    if ($isStaging) {
        $remoteCmd = @"
cd $remoteDir
if [ ! -f .env.staging ] && [ -f /opt/lzhcard/.env ]; then cp /opt/lzhcard/.env .env.staging; fi
cp server/docker-compose.staging.yml docker-compose.staging.yml
docker compose -f docker-compose.staging.yml up -d --build
docker compose -f docker-compose.staging.yml exec -T api-staging npm run migrate
echo '[提示] 若尚未開啟測試服 Tailscale Funnel 8443 埠，可於伺服器執行一次：sudo tailscale funnel --bg --https=8443 http://127.0.0.1:3001'
"@
    } else {
        $remoteCmd = @"
cd $remoteDir
if [ -f docker-compose.yml ] || [ -f compose.yaml ] || [ -f compose.yml ]; then
  docker compose up -d --build
  SVC=`$(docker compose ps --services | grep -E 'api|server|backend|app' | head -n1)
  if [ -n "`$SVC" ]; then docker compose exec -T "`$SVC" npm run migrate; fi
else
  export PATH="`$HOME/.nvm/versions/node/`$(ls `$HOME/.nvm/versions/node 2>/dev/null | tail -n1)/bin:/usr/local/bin:`$PATH"
  cd $remoteDir/server && npm install --no-audit --no-fund && npm run build && npm run migrate && (pm2 reload all || sudo systemctl restart lzhcard-server || true)
fi
"@
    }
    ssh -t $ServerHost $remoteCmd
} else {
    Write-Host "[警告] SCP 同步失敗，請確認伺服器開機或執行「設定伺服器免密SSH.bat」。" -ForegroundColor Yellow
}

# 5. 正式服額外更新 Cloudflare Worker 與 GitHub
if (-not $isStaging) {
    Write-Host "`n[5/5] 部署 Cloudflare Worker 與推送 GitHub..." -ForegroundColor Cyan
    Push-Location "D:\lzhcard\cloudflare-worker"
    cmd /c "npx wrangler deploy"
    Pop-Location

    git add -A
    git commit -m "deploy(prod): LZHCard 正式服更新" 2>$null
    git push -u origin main
} else {
    Write-Host "`n[5/5] 測試服部署完成！不更動正式服、Cloudflare Worker 與 GitHub main。" -ForegroundColor Green
}

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host "  ✅ $Env 部署流程完成！" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
