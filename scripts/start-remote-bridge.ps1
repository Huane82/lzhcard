param(
    [switch]$PrivateOnly,
    [switch]$Background,
    [switch]$NoStartup,
    [int]$Port = 48620
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectDir = 'D:\lzhcard'
$BridgeScript = Join-Path $ProjectDir 'scripts\remote-bridge.mjs'
$SecretFile = Join-Path $ProjectDir '.remote-bridge.secret.json'
$StartupDir = [Environment]::GetFolderPath('Startup')
$StartupVbs = Join-Path $StartupDir 'LZHCard-RemoteBridge.vbs'
$AgyBinDir = Join-Path $env:LOCALAPPDATA 'agy\bin'
if (Test-Path $AgyBinDir) {
    $env:PATH = "$AgyBinDir;$env:PATH"
}
Set-Location $ProjectDir

# 自動整合開機背景自啟（除非明確傳入 -NoStartup）
$startupStatusLabel = '未啟用'
if (-not $NoStartup) {
    try {
        $selfScript = Join-Path $ProjectDir 'scripts\start-remote-bridge.ps1'
        $vbsContent = @"
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""$selfScript"" -Background", 0, False
"@
        Set-Content -Path $StartupVbs -Value $vbsContent -Encoding ASCII -Force
        $startupStatusLabel = '已整合啟用（每次開機自動無黑框背景上線）'
    } catch {
        $startupStatusLabel = '寫入失敗（請改用系統管理員重試）'
    }
} elseif (Test-Path $StartupVbs) {
    $startupStatusLabel = '已啟用'
}

# 檢查官方 agy CLI 連線狀態（免 IDE 暫存同步、免 API Key）
$agyCliExe = (Get-Command agy -ErrorAction SilentlyContinue).Source
$agyCliLabel = '未偵測到 agy CLI'
if ($agyCliExe) {
    $agyVer = (& $agyCliExe --version 2>$null | Select-Object -First 1)
    $agyCliLabel = "已連線（官方 agy CLI $($agyVer.Trim()) · 免同步免 API Key）"
}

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

# 一鍵背景常駐啟動（關閉此終端視窗後仍持續在背景運行，並自動同步 Meta Muse 雲端邊緣）
Start-Process -FilePath 'node.exe' -ArgumentList "`"$BridgeScript`"" -WorkingDirectory $ProjectDir -WindowStyle Hidden
$healthReady = $false
for ($i = 0; $i -lt 16; $i++) {
    Start-Sleep -Milliseconds 350
    $healthRaw = (& curl.exe -sS --max-time 2 "http://127.0.0.1:$Port/health" 2>$null) -join ''
    if ($healthRaw -match 'lzhcard-remote-bridge') {
        $healthReady = $true
        break
    }
}

Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host '  LZHCard 遠端中控＋Antigravity＋開機自啟 一鍵整合服務' -ForegroundColor Cyan
Write-Host '==================================================================' -ForegroundColor Cyan
Write-Host "  1. 橋接狀態      : $(if ($healthReady) { '已於背景常駐運行（關閉本視窗也不會中斷）' } else { '啟動中，請稍候 2 秒重新檢測' })" -ForegroundColor Green
Write-Host "  2. Tailscale 網址: $publicUrl" -ForegroundColor Green
Write-Host "     連線模式      : $tsModeLabel" -ForegroundColor Gray
Write-Host "  3. 32 碼配對密鑰 : $($secretObj.token)" -ForegroundColor Green
Write-Host "  4. Antigravity   : $agyCliLabel" -ForegroundColor Cyan
Write-Host "  5. 開機自動啟動  : $startupStatusLabel" -ForegroundColor Cyan
Write-Host "  6. Meta Muse MCP : https://lzhcard-muse-bridge.tomlin980415.workers.dev/mcp" -ForegroundColor Cyan
Write-Host "     安全防護      : 僅允許 IG @lzh_2983 · 緊急切斷請雙擊「緊急切斷Muse權限.bat」" -ForegroundColor Gray
if ($tsWarning) {
    Write-Host ''
    Write-Host "  [提醒] $tsWarning" -ForegroundColor Yellow
}
Write-Host ''
Write-Host '  [完成] 所有服務已於背景常駐並綁定開機自啟，可安心關閉本視窗！' -ForegroundColor Green
Write-Host '==================================================================' -ForegroundColor Cyan
exit 0
