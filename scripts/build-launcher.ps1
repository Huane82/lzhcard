param(
    [switch]$BuildLauncher,
    [switch]$BuildGameZip,
    [switch]$InteractiveGameRelease,
    [ValidateSet('prod', 'staging')]
    [string]$Channel = 'staging',
    [string]$GameVersion = '',
    [switch]$PublishGitHub,
    [switch]$OpenOutput
)

$ErrorActionPreference = 'Stop'
[Console]::InputEncoding  = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

if ($InteractiveGameRelease) {
    Write-Host '==========================================================' -ForegroundColor Cyan
    Write-Host '  LZHCard 電腦版遊戲更新封包建置與發布工具' -ForegroundColor Cyan
    Write-Host '==========================================================' -ForegroundColor Cyan
    Write-Host ''
    Write-Host '請選擇要建置的頻道：'
    Write-Host '  [1] 測試服 (staging) — 預設推薦，先驗證無誤'
    Write-Host '  [2] 正式服 (prod)    — 僅於測試服驗證完成後使用'
    Write-Host ''
    $chChoice = Read-Host '請輸入選項 (1 或 2，預設 1)'
    $Channel = if ($chChoice -eq '2') { 'prod' } else { 'staging' }
    Write-Host ''
    $pubChoice = Read-Host '是否打包完成後直接透過 GitHub CLI 上傳至 GitHub Releases？(y/N)'
    if ($pubChoice -match '^[yY]$') { $PublishGitHub = $true }
    $BuildGameZip = $true
    $OpenOutput = $true
    Write-Host ''
    Write-Host "即將執行：頻道=$Channel PublishGitHub=$PublishGitHub" -ForegroundColor Yellow
}

$RootDir = Split-Path -Parent $PSScriptRoot
$LauncherDir = Join-Path $RootDir 'desktop-launcher'
$WidgetDir = Join-Path $RootDir 'desktop-widget'
$ManifestWebPath = Join-Path $RootDir 'www\data\launcher-manifest.json'
$ManifestBundledPath = Join-Path $LauncherDir 'assets\launcher-manifest.json'
$ReleaseOutDir = Join-Path $LauncherDir 'releases'
$RepoSlug = 'Huane82/lzhcard'

if (-not $BuildLauncher -and -not $BuildGameZip) {
    $BuildLauncher = $true
}

function Get-AppVersion {
    if ($GameVersion -and $GameVersion.Trim().Length -gt 0) {
        return $GameVersion.Trim()
    }
    $verFile = Join-Path $RootDir 'www\js\version.js'
    if (Test-Path $verFile) {
        $raw = Get-Content -Raw -Encoding UTF8 $verFile
        if ($raw -match "CURRENT_VERSION\s*=\s*'([^']+)'") {
            return $Matches[1]
        }
    }
    return '18.1.0'
}

function Sync-LauncherAssets {
    $assetsDir = Join-Path $LauncherDir 'assets'
    New-Item -ItemType Directory -Force -Path $assetsDir | Out-Null
    $pairs = @(
        @((Join-Path $WidgetDir 'build\icon.ico'), (Join-Path $assetsDir 'icon.ico')),
        @((Join-Path $WidgetDir 'build\icon.png'), (Join-Path $assetsDir 'icon.png')),
        @((Join-Path $RootDir 'www\images\gacha\banner_standard_village.jpg'), (Join-Path $assetsDir 'hero-prod.jpg')),
        @((Join-Path $RootDir 'www\images\gacha\banner_limited_kika.jpg'), (Join-Path $assetsDir 'hero-staging.jpg')),
        @($ManifestWebPath, $ManifestBundledPath)
    )
    foreach ($p in $pairs) {
        if (Test-Path $p[0]) {
            Copy-Item -Force $p[0] $p[1]
        }
    }
    Write-Host '[Assets] Launcher assets synced.' -ForegroundColor Cyan
}

function Publish-ToGitHubRelease {
    param(
        [string]$Tag,
        [string]$Title,
        [string]$Notes,
        [string]$FilePath,
        [bool]$IsPrerelease = $false
    )
    $ghCmd = Get-Command gh -ErrorAction SilentlyContinue
    if (-not $ghCmd) {
        Write-Host '[GitHub] 未偵測到 GitHub CLI (gh)，請先手動上傳檔案至 GitHub Releases：' -ForegroundColor Yellow
        Write-Host "         https://github.com/$RepoSlug/releases/new?tag=$Tag" -ForegroundColor Yellow
        Write-Host "         檔案位置：$FilePath" -ForegroundColor Yellow
        return
    }
    Write-Host "[GitHub] 正在發布至 $RepoSlug ($Tag)..." -ForegroundColor Cyan
    & gh release view $Tag --repo $RepoSlug *> $null
    if ($LASTEXITCODE -eq 0) {
        & gh release upload $Tag $FilePath --repo $RepoSlug --clobber
    } else {
        $createArgs = @('release', 'create', $Tag, $FilePath, '--repo', $RepoSlug, '--title', $Title, '--notes', $Notes)
        if ($IsPrerelease) { $createArgs += '--prerelease' }
        & gh @createArgs
    }
    if ($LASTEXITCODE -ne 0) {
        throw "GitHub Release 發布失敗（ExitCode=$LASTEXITCODE）。請確認已執行 gh auth login。"
    }
    Write-Host "[GitHub] 發布成功：https://github.com/$RepoSlug/releases/tag/$Tag" -ForegroundColor Green
}

if ($BuildGameZip) {
    $ver = Get-AppVersion
    Write-Host "=== [1/4] 開始打包 LZHCard 電腦版完整客戶端 ($Channel v$ver) ===" -ForegroundColor Cyan

    if (-not (Test-Path (Join-Path $WidgetDir 'node_modules'))) {
        Push-Location $WidgetDir
        try {
            cmd /c "npm install"
            if ($LASTEXITCODE -ne 0) { throw 'desktop-widget npm install 失敗' }
        } finally { Pop-Location }
    }

    Push-Location $WidgetDir
    try {
        cmd /c "npx electron-builder --win dir -c.win.signAndEditExecutable=false"
        if ($LASTEXITCODE -ne 0) { throw 'electron-builder --win dir 失敗' }
    } finally { Pop-Location }

    $unpackedDir = Join-Path $WidgetDir 'dist-widget\win-unpacked'
    if (-not (Test-Path $unpackedDir)) {
        throw "找不到解壓輸出目錄：$unpackedDir"
    }

    New-Item -ItemType Directory -Force -Path $ReleaseOutDir | Out-Null
    $zipName = "LZHCard-Windows-$Channel-v$ver.zip"
    $zipPath = Join-Path $ReleaseOutDir $zipName
    if (Test-Path $zipPath) { Remove-Item -Force $zipPath }

    Write-Host "=== [2/4] 壓縮為更新封包：$zipName ===" -ForegroundColor Cyan
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::CreateFromDirectory($unpackedDir, $zipPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)

    $sizeBytes = (Get-Item $zipPath).Length
    $sha256 = (Get-FileHash -Algorithm SHA256 -Path $zipPath).Hash.ToLowerInvariant()
    $tag = "desktop-$Channel-v$ver"
    $zipUrl = "https://github.com/$RepoSlug/releases/download/$tag/$zipName"
    $today = (Get-Date).ToString('yyyy-MM-dd')
    $nowIso = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ssK')

    Write-Host ("=== [3/4] 更新雲端清單 launcher-manifest.json (大小: {0:N2} MB, SHA256: {1}...) ===" -f ($sizeBytes / 1MB), $sha256.Substring(0, 12)) -ForegroundColor Cyan
    $manifestObj = Get-Content -Raw -Encoding UTF8 $ManifestWebPath | ConvertFrom-Json
    $manifestObj.updatedAt = $nowIso
    $ch = $manifestObj.channels.$Channel
    $ch.version = $ver
    $ch.releaseTag = $tag
    $ch.releaseDate = $today
    $ch.zipUrl = $zipUrl
    $ch.sizeBytes = [int64]$sizeBytes
    $ch.sha256 = $sha256

    $jsonText = $manifestObj | ConvertTo-Json -Depth 12
    [System.IO.File]::WriteAllText($ManifestWebPath, $jsonText, (New-Object System.Text.UTF8Encoding($false)))
    Copy-Item -Force $ManifestWebPath $ManifestBundledPath

    Write-Host "[OK] 更新封包完成：$zipPath" -ForegroundColor Green
    if ($PublishGitHub) {
        Write-Host "=== [4/4] 上傳至 GitHub Releases ($tag) ===" -ForegroundColor Cyan
        $title = "LZHCard Windows ($Channel) v$ver"
        $notes = "LZHCard 電腦版完整客戶端（頻道：$Channel，版本：v$ver）。SHA-256: ``$sha256``"
        Publish-ToGitHubRelease -Tag $tag -Title $title -Notes $notes -FilePath $zipPath -IsPrerelease ($Channel -eq 'staging')
    } else {
        Write-Host "[提示] 尚未上傳 GitHub Releases；請執行：gh release create $tag `"$zipPath`" --repo $RepoSlug" -ForegroundColor Yellow
        Write-Host "[提示] 若要讓啟動器立刻讀取新版本號，請將更新後的 www/data/launcher-manifest.json 部署至對應環境（測試服優先）。" -ForegroundColor Yellow
    }

    if ($OpenOutput) {
        Start-Process explorer.exe $ReleaseOutDir
    }
}

if ($BuildLauncher) {
    Write-Host '=== [Launcher 1/3] 同步資源與安裝相依套件 ===' -ForegroundColor Cyan
    Sync-LauncherAssets

    if (-not (Test-Path (Join-Path $LauncherDir 'node_modules\electron'))) {
        Push-Location $LauncherDir
        try {
            cmd /c "npm install"
            if ($LASTEXITCODE -ne 0) { throw 'desktop-launcher npm install 失敗' }
        } finally { Pop-Location }
    }

    Write-Host '=== [Launcher 2/3] 封裝 Windows NSIS 安裝檔 (.exe) ===' -ForegroundColor Cyan
    Push-Location $LauncherDir
    try {
        cmd /c "npx electron-builder --win nsis -c.win.signAndEditExecutable=false"
        if ($LASTEXITCODE -ne 0) { throw 'electron-builder --win nsis 失敗' }
    } finally { Pop-Location }

    $pkg = Get-Content -Raw -Encoding UTF8 (Join-Path $LauncherDir 'package.json') | ConvertFrom-Json
    $lver = $pkg.version
    $exePath = Join-Path $LauncherDir "dist-launcher\LZHCard-Launcher-Setup-$lver.exe"
    if (-not (Test-Path $exePath)) {
        $fallbackExe = Get-ChildItem (Join-Path $LauncherDir 'dist-launcher\*.exe') -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($fallbackExe) { $exePath = $fallbackExe.FullName }
    }

    if (Test-Path $exePath) {
        $item = Get-Item $exePath
        $hash = (Get-FileHash -Algorithm SHA256 -Path $exePath).Hash.ToLowerInvariant()
        Write-Host '=== [Launcher 3/3] 打包成功 ===' -ForegroundColor Green
        Write-Host ("檔案：{0}" -f $exePath) -ForegroundColor Green
        Write-Host ("大小：{0:N2} MB" -f ($item.Length / 1MB)) -ForegroundColor Green
        Write-Host ("SHA256：{0}" -f $hash) -ForegroundColor Green

        if ($PublishGitHub) {
            $ltag = "launcher-v$lver"
            Publish-ToGitHubRelease -Tag $ltag -Title "LZHCard Launcher v$lver" -Notes "LZHCard 電腦啟動器 Windows 安裝檔 v$lver。SHA-256: ``$hash``" -FilePath $exePath -IsPrerelease $false
        }
        if ($OpenOutput) {
            Start-Process explorer.exe (Split-Path -Parent $exePath)
        }
    } else {
        throw '找不到產出的啟動器安裝檔！'
    }
}
