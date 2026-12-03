$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$StartupDir = [Environment]::GetFolderPath('Startup')
$VbsPath = Join-Path $StartupDir 'LZHCard-RemoteBridge.vbs'
$StartPs1 = 'D:\lzhcard\scripts\start-remote-bridge.ps1'

Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host '  ⚙️  LZHCard 遠端中控橋接 — Windows 開機自動啟動設定' -ForegroundColor Cyan
Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host "  目前狀態：$(if (Test-Path $VbsPath) { '✅ 已啟用開機背景自動啟動' } else { '⏸️ 尚未啟用' })" -ForegroundColor Yellow
Write-Host ''
Write-Host '  [1] 啟用開機背景自動啟動（無黑框、自動掛載 Tailscale HTTPS 並立即啟動）' -ForegroundColor Green
Write-Host '  [2] 取消開機自動啟動並停止背景橋接服務' -ForegroundColor Red
Write-Host ''

$choice = Read-Host '請輸入選項 [1/2]（預設 1）'
if ($choice -eq '2') {
    if (Test-Path $VbsPath) { Remove-Item $VbsPath -Force }
    $existing = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
                Where-Object { $_.CommandLine -like '*remote-bridge.mjs*' }
    foreach ($p in $existing) {
        try { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
    }
    Write-Host '[OK] 已移除開機自動啟動並停止背景橋接服務。' -ForegroundColor Green
    exit 0
}

$vbsContent = @"
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""$StartPs1"" -Background", 0, False
"@
Set-Content -Path $VbsPath -Value $vbsContent -Encoding ASCII

Write-Host "[OK] 已建立開機靜默啟動檔：$VbsPath" -ForegroundColor Green
Write-Host '[*] 正在背景立即啟動遠端中控橋接服務...' -ForegroundColor Cyan
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$StartPs1" -Background
Start-Sleep -Seconds 2

$secretFile = 'D:\lzhcard\.remote-bridge.secret.json'
if (Test-Path $secretFile) {
    $sec = Get-Content $secretFile -Raw -Encoding UTF8 | ConvertFrom-Json
    Write-Host ''
    Write-Host '  🔑 您的 32 碼配對密鑰（貼入管理員面板「🤖 遠端中控」一次即可）：' -ForegroundColor Yellow
    Write-Host "     $($sec.token)" -ForegroundColor Green
}
Write-Host '[OK] 遠端中控橋接已在背景運行，日後開機將全自動上線！' -ForegroundColor Green
