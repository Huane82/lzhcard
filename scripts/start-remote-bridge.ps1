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
if ($tsExe) {
    $tsStatusRaw = & $tsExe status --json 2>$null
    if ($LASTEXITCODE -eq 0 -and $tsStatusRaw) {
        try {
            $tsStatus = $tsStatusRaw | ConvertFrom-Json
            $dnsName = [string]($tsStatus.Self.DNSName)
            if ($dnsName) {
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
            }
        } catch {}
    }
}

if ($Background) {
    Start-Process -FilePath 'node.exe' -ArgumentList "`"$BridgeScript`"" -WorkingDirectory $ProjectDir -WindowStyle Hidden
    exit 0
}

Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host '  🤖 LZHCard 遠端中控橋接服務（Tailscale HTTPS 加密直連）' -ForegroundColor Cyan
Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host "  1. 橋接網址（請貼入管理員面板「遠端中控」）：" -ForegroundColor Yellow
Write-Host "     $publicUrl" -ForegroundColor Green
Write-Host "  2. 32 碼配對密鑰（請貼入管理員面板儲存一次即可）：" -ForegroundColor Yellow
Write-Host "     $($secretObj.token)" -ForegroundColor Green
Write-Host ''
Write-Host '  [提示] 保持此視窗開啟即可遠端遙控；若要背景開機自動啟動，' -ForegroundColor Gray
Write-Host '         請雙擊「設定遠端橋接開機自動啟動.bat」。' -ForegroundColor Gray
Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host ''

& node.exe "$BridgeScript"
