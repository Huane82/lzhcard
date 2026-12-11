$ErrorActionPreference = 'Continue'
Set-Location D:\lzhcard

Write-Host "=== 1. 複製新生成極簡狐狸 Logo 與動漫角色／桌寵立繪 ===" -ForegroundColor Cyan
$srcImg = "C:\Users\tomli\.gemini\antigravity\brain\e6ec09f0-6c1d-405b-afb2-8f57cac82078\scratch\assets\images"
if (Test-Path $srcImg) {
    robocopy $srcImg "D:\lzhcard\www\images" /E /NFL /NDL /NJH /NJS | Out-Null
    Write-Host "[OK] 圖檔複製完成：" -ForegroundColor Green
    Get-ChildItem "D:\lzhcard\www\images" -Recurse -File | ForEach-Object { Write-Host ("  - {0} ({1} bytes)" -f $_.FullName.Replace("D:\lzhcard\www\", ""), $_.Length) }
}

Write-Host "`n=== 2. 驗證前端 Vite 建置 ===" -ForegroundColor Cyan
node "D:\lzhcard\node_modules\vite\bin\vite.js" build
if ($LASTEXITCODE -eq 0) {
    Write-Host "[OK] Vite build 成功！" -ForegroundColor Green
} else {
    Write-Host "[WARN] Vite build 回傳代碼 $LASTEXITCODE" -ForegroundColor Yellow
}

Write-Host "`n=== 3. 部署 Firebase Hosting ===" -ForegroundColor Cyan
cmd /c "firebase deploy --only hosting"
if ($LASTEXITCODE -eq 0) {
    Write-Host "[OK] Firebase Hosting 部署完成！" -ForegroundColor Green
} else {
    Write-Host "[WARN] Firebase 部署代碼 $LASTEXITCODE" -ForegroundColor Yellow
}

Write-Host "`n=== 4. 上傳自架伺服器程式碼 (192.168.0.84) ===" -ForegroundColor Cyan
scp -r -o BatchMode=yes -o ConnectTimeout=8 "D:\lzhcard\server" "lzhadmin@192.168.0.84:/opt/lzhcard/"
if ($LASTEXITCODE -eq 0) {
    Write-Host "[OK] 已上傳 server 至 192.168.0.84，嘗試執行資料庫遷移與重啟..." -ForegroundColor Green
    ssh -o BatchMode=yes -o ConnectTimeout=8 "lzhadmin@192.168.0.84" "cd /opt/lzhcard/server && npm run build && npm run migrate && (pm2 reload all || systemctl restart lzhcard-server || true)"
} else {
    Write-Host "[INFO] 自架伺服器 SSH 需要互動密碼或目前離線（稍後可手動執行 D:\覆蓋檔案到伺服器.txt 內指令）" -ForegroundColor Yellow
}

Write-Host "`n=== 5. 部署 Cloudflare Worker ===" -ForegroundColor Cyan
Push-Location "D:\lzhcard\cloudflare-worker"
cmd /c "npx wrangler deploy"
if ($LASTEXITCODE -eq 0) {
    Write-Host "[OK] Cloudflare Worker 部署完成！" -ForegroundColor Green
} else {
    Write-Host "[WARN] Cloudflare Worker 部署代碼 $LASTEXITCODE" -ForegroundColor Yellow
}
Pop-Location

Write-Host "`n=== 6. 推送程式碼至 GitHub ===" -ForegroundColor Cyan
git add -A
git commit -m "v15: Apple風UI重設計、管理員新用戶同步、離線辭典字根音庫、嚮導伴侶、狐狸桌寵、情境對話與3D大世界"
git push -u origin main
if ($LASTEXITCODE -eq 0) {
    Write-Host "[OK] GitHub 推送完成！" -ForegroundColor Green
} else {
    Write-Host "[WARN] Git push 回傳代碼 $LASTEXITCODE" -ForegroundColor Yellow
}

Write-Host "`n=== 全部流程執行結束 ===" -ForegroundColor Cyan
