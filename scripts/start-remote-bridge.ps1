param(
    [switch]$PrivateOnly,
    [switch]$Background,
    [int]$Port = 48620
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectDir = 'D:\lzhcard'
$BridgeScript = Join-Path $ProjectDir 'scripts\remote-bridge.mjs'
$SecretFile = Join-Path $ProjectDir '.remote-bridge.secret.json'
Set-Location $ProjectDir

# 若已有舊的橋接程序，避免埠號衝突
$existing = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
            Where-Object { $_.CommandLine -like '*remote-bridge.mjs*' }
if ($existing) {
    foreach ($p in $existing) {
        try { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
    }
    Start-Sleep -Milliseconds 400
}

# 確保 32 碼配對密鑰已建立
if (-not (Test-Path $SecretFile)) {
    $bytes = New-Object byte[] 24
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $tok = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
    @{ token = $tok; createdAt = (Get-Date).ToString('o') } | ConvertTo-Json | Set-Content -Path $SecretFile -Encoding UTF8
}
$secretObj = Get-Content $SecretFile -Raw -Encoding UTF8 | ConvertFrom-Json

# 自動配置 Tailscale HTTPS 加密通道
$tsExe = (Get-Command tailscale -ErrorAction SilentlyContinue).Source
if (-not $tsExe -and (Test-Path 'C:\Program Files\Tailscale\tailscale.exe')) {
    $tsExe = 'C:\Program Files\Tailscale\tailscale.exe'
}

$publicUrl = "http://127.0.0.1:$Port"
$tsWarning = ''
if ($tsExe) {
    $tsStatusRaw = (& $tsExe status --json 2>$null) -join "`n"
    if ($LASTEXITCODE -eq 0 -and -not [string]::IsNullOrWhiteSpace($tsStatusRaw)) {
        try {
            $tsStatus = $tsStatusRaw | ConvertFrom-Json
            $backendState = [string]($tsStatus.BackendState)
            $dnsName = [string]($tsStatus.Self.DNSName)
            if ($backendState -eq 'Running' -and $dnsName) {
                $dnsName = $dnsName.TrimEnd('.')
                if ($PrivateOnly) {
                    & $tsExe serve --bg $Port 2>$null | Out-Null
                } else {
                    & $tsExe funnel --bg $Port 2>$null | Out-Null
                    if ($LASTEXITCODE -ne 0) {
                        & $tsExe serve --bg $Port 2>$null | Out-Null
                    }
                }
                $publicUrl = "https://$dnsName"
            } else {
                $hostLower = ([string]($tsStatus.Self.HostName)).ToLower()
                if (-not $hostLower) { $hostLower = $env:COMPUTERNAME.ToLower() }
                $tsWarning = "偵測到本機 Tailscale 目前尚未登入啟動（狀態：$backendState）。請先開啟電腦的 Tailscale 並登入您的帳號，完成後重開本視窗即可自動取得 https://$hostLower.tailee5605.ts.net"
                if (-not $Background) {
                    $tsGui = 'C:\Program Files\Tailscale\tailscale-ipn.exe'
                    if (Test-Path $tsGui) {
                        try { Start-Process -FilePath $tsGui } catch {}
                    }
                }
            }
        } catch {}
    }
}

if ($Background) {
    Start-Process -FilePath 'node.exe' -ArgumentList "`"$BridgeScript`"" -WorkingDirectory $ProjectDir -WindowStyle Hidden
    exit 0
}

Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host '  🤖 LZHCard v15.8.0 遠端中控橋接服務（Tailscale HTTPS 加密直連）' -ForegroundColor Cyan
Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host "  1. 橋接網址（請貼入管理員面板「🤖 遠端中控」）：" -ForegroundColor Yellow
Write-Host "     $publicUrl" -ForegroundColor Green
Write-Host "  2. 32 碼配對密鑰（請貼入管理員面板儲存一次即可）：" -ForegroundColor Yellow
Write-Host "     $($secretObj.token)" -ForegroundColor Green
if ($tsWarning) {
    Write-Host ''
    Write-Host "  [提醒] $tsWarning" -ForegroundColor Yellow
}
Write-Host ''
Write-Host '  [提示] 保持此視窗開啟即可遠端遙控；若要背景開機自動啟動，' -ForegroundColor Gray
Write-Host '         請雙擊「設定遠端橋接開機自動啟動.bat」。' -ForegroundColor Gray
Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host ''

& node.exe "$BridgeScript"
