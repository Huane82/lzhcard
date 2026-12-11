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
$AgyBinDir = Join-Path $env:LOCALAPPDATA 'agy\bin'
if (Test-Path $AgyBinDir) {
    $env:PATH = "$AgyBinDir;$env:PATH"
}
Set-Location $ProjectDir

# 若已有舊的橋接程序或埠號佔用，嘗試優雅清理；若背景已有同服務且受保護則直接共用
$existingPids = New-Object 'System.Collections.Generic.HashSet[int]'
$existing = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
            Where-Object { $_.CommandLine -like '*remote-bridge.mjs*' }
if ($existing) {
    foreach ($p in $existing) { [void]$existingPids.Add([int]$p.ProcessId) }
}
try {
    $tcpOwners = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $tcpOwners) {
        if ($c.OwningProcess -gt 0) { [void]$existingPids.Add([int]$c.OwningProcess) }
    }
} catch {}

foreach ($pidToStop in $existingPids) {
    try { Stop-Process -Id $pidToStop -Force -ErrorAction SilentlyContinue } catch {}
}
if ($existingPids.Count -gt 0) { Start-Sleep -Milliseconds 450 }

# 確保 32 碼配對密鑰已建立（無 BOM UTF-8 避免 JSON 解析相容問題）
if (-not (Test-Path $SecretFile)) {
    $bytes = New-Object byte[] 24
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $tok = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
    $jsonOut = @{ token = $tok; createdAt = (Get-Date).ToString('o') } | ConvertTo-Json
    [System.IO.File]::WriteAllText($SecretFile, $jsonOut, [System.Text.UTF8Encoding]::new($false))
}
$secretObj = (Get-Content $SecretFile -Raw -Encoding UTF8).TrimStart([char]0xFEFF) | ConvertFrom-Json

# 自動配置 Tailscale HTTPS 加密通道（若尚未啟動會自動喚起並等待連線就緒）
$tsExe = (Get-Command tailscale -ErrorAction SilentlyContinue).Source
if (-not $tsExe -and (Test-Path 'C:\Program Files\Tailscale\tailscale.exe')) {
    $tsExe = 'C:\Program Files\Tailscale\tailscale.exe'
}

function Get-TailscaleState([string]$Exe) {
    $raw = (& $Exe status --json 2>$null) -join "`n"
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($raw)) { return $null }
    try { return ($raw | ConvertFrom-Json) } catch { return $null }
}

$publicUrl = "http://127.0.0.1:$Port"
$tsModeLabel = '僅本機'
$tsWarning = ''
if ($tsExe) {
    $tsStatus = Get-TailscaleState $tsExe
    if (-not $tsStatus -or [string]$tsStatus.BackendState -ne 'Running') {
        if (-not $Background) {
            Write-Host '[*] 正在啟用 Tailscale 背景常駐連線 (--unattended)...' -ForegroundColor Cyan
        }
        & $tsExe up --unattended --timeout=10s 2>$null | Out-Null
        Start-Sleep -Seconds 1
        $tsStatus = Get-TailscaleState $tsExe
    }

    if ($tsStatus -and [string]$tsStatus.BackendState -eq 'Running' -and [string]$tsStatus.Self.DNSName) {
        $dnsName = ([string]$tsStatus.Self.DNSName).TrimEnd('.')
        if ($PrivateOnly) {
            & $tsExe serve --bg $Port 2>&1 | Out-Null
            $tsModeLabel = 'Tailscale Serve（僅限同帳號 VPN 裝置）'
            $publicUrl = "https://$dnsName"
        } else {
            $funnelOut = (& $tsExe funnel --bg $Port 2>&1 | ForEach-Object { [string]$_ }) -join "`n"
            if ($LASTEXITCODE -eq 0) {
                $tsModeLabel = 'Tailscale Funnel（公網 HTTPS，手機免開 VPN 也能連）'
                $publicUrl = "https://$dnsName"
            } else {
                & $tsExe serve --bg $Port 2>&1 | Out-Null
                $tsModeLabel = 'Tailscale Serve（手機請開啟 Tailscale VPN 連線）'
                $publicUrl = "https://$dnsName"
                if ($funnelOut -match 'https://login\.tailscale\.com/\S+') {
                    $tsWarning = "本機尚未開啟公網 Funnel，已先啟用私人 Serve（手機開啟 Tailscale 即可連）；若要免 VPN 公網直連，請在瀏覽器開啟一次啟用連結：$($Matches[0])"
                } else {
                    $tsWarning = "Funnel 啟用訊息：$($funnelOut.Trim())（已自動退回 Tailscale Serve，手機開啟 Tailscale App 即可連上）"
                }
            }
        }
    } else {
        $hostLower = if ($tsStatus -and $tsStatus.Self.HostName) { ([string]$tsStatus.Self.HostName).ToLower() } else { $env:COMPUTERNAME.ToLower() }
        $stName = if ($tsStatus) { [string]$tsStatus.BackendState } else { 'Offline' }
        $tsWarning = "偵測到本機 Tailscale 目前尚未登入啟動（狀態：$stName）。請先在右下角 Tailscale 登入帳號後重開本視窗，即可自動掛載 https://$hostLower.tailee5605.ts.net"
    }
}

if ($Background) {
    Start-Process -FilePath 'node.exe' -ArgumentList "`"$BridgeScript`"" -WorkingDirectory $ProjectDir -WindowStyle Hidden
    exit 0
}

Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host '  🤖 LZHCard 遠端中控橋接服務（Tailscale HTTPS 加密直連）' -ForegroundColor Cyan
Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host "  1. 橋接網址（請貼入管理員面板「🤖 遠端中控」）：" -ForegroundColor Yellow
Write-Host "     $publicUrl" -ForegroundColor Green
Write-Host "     連線模式：$tsModeLabel" -ForegroundColor Gray
Write-Host "  2. 32 碼配對密鑰（請貼入管理員面板儲存一次即可）：" -ForegroundColor Yellow
Write-Host "     $($secretObj.token)" -ForegroundColor Green
Write-Host "  3. Meta Muse × IG 專屬 MCP 端點（僅允許 @lzh_2983）：" -ForegroundColor Yellow
Write-Host "     https://lzhcard-muse-bridge.tomlin980415.workers.dev/mcp" -ForegroundColor Cyan
Write-Host "     緊急切斷：雙擊「緊急切斷Muse權限.bat」或於管理員面板一鍵切斷" -ForegroundColor Gray
if ($tsWarning) {
    Write-Host ''
    Write-Host "  [提醒] $tsWarning" -ForegroundColor Yellow
}
Write-Host ''
Write-Host '  [提示] 保持此視窗開啟即可遠端遙控；若要背景開機自動啟動，' -ForegroundColor Gray
Write-Host '         請雙擊「設定遠端橋接開機自動啟動.bat」。' -ForegroundColor Gray
Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host ''

# 若埠號仍由背景同服務佔用且健康檢查正常，直接提示已上線而不報錯
$stillListening = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($stillListening) {
    $healthRaw = (& curl.exe -sS --max-time 3 "http://127.0.0.1:$Port/health" 2>$null) -join ''
    if ($healthRaw -match 'lzhcard-remote-bridge') {
        Write-Host "[OK] 遠端中控橋接服務已在背景運行中（http://127.0.0.1:$Port），可直接用上方網址與密鑰連線！" -ForegroundColor Green
        exit 0
    }
}

& node.exe "$BridgeScript"
