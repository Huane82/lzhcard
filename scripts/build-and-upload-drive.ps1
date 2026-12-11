param(
    [ValidateSet('prod', 'staging')]
    [string]$TargetEnv = 'prod',
    [switch]$NonInteractive,
    [switch]$SkipPush,
    [string]$CommitMessage = '',
    [switch]$SkipIos,
    [switch]$SkipAndroid,
    [switch]$SkipWindows,
    [switch]$SkipUpload,
    [switch]$DeployHosting,
    [switch]$ReuseLocalBuilds,
    [long]$AttachRunId = 0,
    [string]$DriveRemote = 'gdrive',
    [string]$DriveRoot = 'lzhcard',
    [string]$PrivateStagingFolder = '你看不到我',
    [string]$WorkflowFile = 'build-ios-ipa.yml'
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectDir = 'D:\lzhcard'
$IosZipPath = 'D:\lzhcard-ios-ipa.zip'
$IosExtractDir = 'D:\lzhcard-ios-ipa'
$DesktopDir = Join-Path $ProjectDir 'desktop-widget'
$AndroidDir = Join-Path $ProjectDir 'android'

Set-Location $ProjectDir

function Invoke-NativeSilent([string]$ExePath, [string[]]$ArgList) {
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'SilentlyContinue'
    try {
        $stdout = & $ExePath @ArgList 2>$null
        $code = $LASTEXITCODE
        return [PSCustomObject]@{
            ExitCode = $code
            Output   = (($stdout | ForEach-Object { [string]$_ }) -join "`n").Trim()
        }
    } finally {
        $ErrorActionPreference = $prevPref
    }
}

function ConvertTo-UtcDateTime($Val) {
    if ($null -eq $Val) { return $null }
    if ($Val -is [DateTime]) { return $Val.ToUniversalTime() }
    if ($Val -is [DateTimeOffset]) { return $Val.UtcDateTime }
    $s = [string]$Val
    $dto = [DateTimeOffset]::MinValue
    if ([DateTimeOffset]::TryParse($s, [System.Globalization.CultureInfo]::InvariantCulture, [System.Globalization.DateTimeStyles]::AssumeUniversal, [ref]$dto)) {
        return $dto.UtcDateTime
    }
    if ([DateTimeOffset]::TryParse($s, [ref]$dto)) {
        return $dto.UtcDateTime
    }
    return $null
}

function Write-Section([string]$Title) {
    Write-Host ''
    Write-Host '==================================================================' -ForegroundColor Cyan
    Write-Host "  $Title" -ForegroundColor Cyan
    Write-Host '==================================================================' -ForegroundColor Cyan
}

function Refresh-ProcessPath {
    $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    $env:Path = "$machinePath;$userPath"
}

function Find-ToolExe([string]$Name, [string[]]$ExtraCandidates) {
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd -and (Test-Path $cmd.Source)) { return $cmd.Source }
    foreach ($pattern in $ExtraCandidates) {
        $matches = Get-ChildItem -Path $pattern -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($matches -and (Test-Path $matches.FullName)) { return $matches.FullName }
    }
    return $null
}

function Ensure-GhCli {
    $candidates = @(
        'C:\Program Files\GitHub CLI\gh.exe',
        'C:\Program Files (x86)\GitHub CLI\gh.exe',
        "$env:LOCALAPPDATA\Programs\GitHub CLI\gh.exe",
        "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\GitHub.cli*\gh.exe",
        "$env:LOCALAPPDATA\Microsoft\WinGet\Links\gh.exe"
    )
    $exe = Find-ToolExe 'gh' $candidates
    if (-not $exe) {
        Write-Host '[*] 偵測到本機尚未安裝 GitHub CLI (gh)，正在透過 winget 自動安裝...' -ForegroundColor Yellow
        winget install --id GitHub.cli -e --accept-package-agreements --accept-source-agreements
        Refresh-ProcessPath
        $exe = Find-ToolExe 'gh' $candidates
    }
    if (-not $exe) {
        throw '找不到 gh.exe！請先安裝 GitHub CLI (https://cli.github.com/) 後重試。'
    }
    return $exe
}

function Ensure-RcloneCli {
    $candidates = @(
        'C:\Program Files\rclone\rclone.exe',
        "$env:LOCALAPPDATA\Microsoft\WinGet\Links\rclone.exe",
        "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\Rclone.Rclone*\*\rclone.exe",
        "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\Rclone.Rclone*\rclone.exe",
        "$env:USERPROFILE\scoop\shims\rclone.exe"
    )
    $exe = Find-ToolExe 'rclone' $candidates
    if (-not $exe) {
        Write-Host '[*] 偵測到本機尚未安裝 rclone，正在透過 winget 自動安裝...' -ForegroundColor Yellow
        winget install --id Rclone.Rclone -e --accept-package-agreements --accept-source-agreements
        Refresh-ProcessPath
        $exe = Find-ToolExe 'rclone' $candidates
    }
    if (-not $exe) {
        throw '找不到 rclone.exe！請手動執行 winget install Rclone.Rclone 後重試。'
    }
    return $exe
}

function Find-LatestLocalApk {
    $apk = Get-ChildItem (Join-Path $AndroidDir 'app\build\outputs\apk') -Recurse -Filter '*.apk' -ErrorAction SilentlyContinue |
           Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $apk -or $apk.Length -lt 102400) { return $null }
    return $apk.FullName
}

function Find-LatestLocalExe {
    $distDir = if (Test-Path (Join-Path $DesktopDir 'dist-widget')) { Join-Path $DesktopDir 'dist-widget' } else { Join-Path $DesktopDir 'dist' }
    $exe = Get-ChildItem $distDir -Filter '*Setup*.exe' -ErrorAction SilentlyContinue |
           Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $exe) {
        $exe = Get-ChildItem $distDir -Filter '*.exe' -ErrorAction SilentlyContinue |
               Sort-Object LastWriteTime -Descending | Select-Object -First 1
    }
    if (-not $exe -or $exe.Length -lt 1048576) { return $null }
    return $exe.FullName
}

function Start-IosWorkflowRun([string]$GhExe, [string]$RepoSlug, [string]$WfFile, [string]$Branch) {
    $triggerUtc = (Get-Date).ToUniversalTime().AddSeconds(-15)
    $dispatchExit = 1
    $dispatchText = ''
    for ($attempt = 1; $attempt -le 4; $attempt++) {
        $dispatchLines = & $GhExe workflow run $WfFile --repo $RepoSlug --ref $Branch 2>&1
        $dispatchExit = $LASTEXITCODE
        $dispatchText = ($dispatchLines | ForEach-Object { [string]$_ }) -join "`n"
        if ($dispatchExit -eq 0) { break }
        if ($attempt -lt 4 -and $dispatchText -match 'HTTP 422|workflow_dispatch') {
            Write-Host "[*] GitHub 正在重新索引剛推送的 Workflow YAML，等待 4 秒後重試 ($attempt/4)..." -ForegroundColor Yellow
            Start-Sleep -Seconds 4
            continue
        }
        break
    }
    if (-not [string]::IsNullOrWhiteSpace($dispatchText)) {
        Write-Host $dispatchText -ForegroundColor Gray
    }
    if ($dispatchExit -ne 0) { throw "觸發 GitHub Workflow ($WfFile @ $Branch) 失敗！" }

    if ($dispatchText -match '/actions/runs/(\d+)') {
        $runId = [long]$Matches[1]
        Write-Host "[OK] GitHub iOS 雲端建置已啟動！Run ID: #$runId" -ForegroundColor Green
        Write-Host "     即時進度網址：https://github.com/$RepoSlug/actions/runs/$runId" -ForegroundColor Gray
        return $runId
    }

    Write-Host '[*] 等待 GitHub 建立建置任務 ID...' -ForegroundColor Cyan
    for ($try = 1; $try -le 12; $try++) {
        Start-Sleep -Seconds 3
        $runsRes = Invoke-NativeSilent $GhExe @('run', 'list', '--repo', $RepoSlug, '--workflow', $WfFile, '--branch', $Branch, '--limit', '5', '--json', 'databaseId,createdAt,status,url')
        if ($runsRes.ExitCode -eq 0 -and -not [string]::IsNullOrWhiteSpace($runsRes.Output)) {
            $runs = @($runsRes.Output | ConvertFrom-Json)
            foreach ($r in $runs) {
                if (-not $r -or -not $r.createdAt) { continue }
                $cUtc = ConvertTo-UtcDateTime $r.createdAt
                if ($cUtc -and $cUtc -ge $triggerUtc) {
                    $runId = [long]$r.databaseId
                    Write-Host "[OK] GitHub iOS 雲端建置已啟動！Run ID: #$runId" -ForegroundColor Green
                    Write-Host "     即時進度網址：$($r.url)" -ForegroundColor Gray
                    return $runId
                }
            }
        }
    }
    throw '已觸發 Workflow 但 36 秒內未取得 Run ID，請至 GitHub Actions 頁面確認。'
}

function Test-RunWasRunnerCapacityTimeout([string]$GhExe, [string]$RepoSlug, [long]$RunId) {
    $viewRes = Invoke-NativeSilent $GhExe @('run', 'view', "$RunId", '--repo', $RepoSlug, '--json', 'jobs')
    if ($viewRes.ExitCode -ne 0 -or [string]::IsNullOrWhiteSpace($viewRes.Output)) { return $false }
    try {
        $data = $viewRes.Output | ConvertFrom-Json
        $jobs = @($data.jobs)
        if ($jobs.Count -gt 0 -and @($jobs[0].steps).Count -eq 0) {
            return $true
        }
    } catch {}
    return $false
}

function Get-AppVersion {
    $verFile = Join-Path $ProjectDir 'www\js\version.js'
    if (Test-Path $verFile) {
        $content = Get-Content $verFile -Raw -Encoding UTF8
        if ($content -match "CURRENT_VERSION\s*=\s*'([^']+)'") {
            return $Matches[1]
        }
    }
    return 'unknown'
}

function Get-GitHubRepoSlug {
    $res = Invoke-NativeSilent 'git' @('remote', 'get-url', 'origin')
    $remoteUrl = $res.Output
    if ($remoteUrl -match 'github\.com[:/]([^/]+/[^/.]+?)(?:\.git)?$') {
        return $Matches[1]
    }
    throw "無法從 git origin 解析 GitHub 儲存庫名稱：$remoteUrl"
}

function Find-JavaHome {
    $candidates = @(
        'C:\Program Files\Android\openjdk\jdk-21.0.8',
        'C:\Program Files\Android\Android Studio\jbr',
        'C:\Program Files\Eclipse Adoptium\jdk-21*',
        'C:\Program Files\Java\jdk-21*',
        'C:\Program Files\Java\jdk-17*'
    )
    foreach ($p in $candidates) {
        $found = Get-Item $p -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
        if ($found -and (Test-Path (Join-Path $found.FullName 'bin\java.exe'))) {
            return $found.FullName
        }
    }
    return $env:JAVA_HOME
}

function Build-AndroidApkLocal {
    Write-Host "`n[Android] 1/3 建置前端 Vite 套件..." -ForegroundColor Cyan
    & node (Join-Path $ProjectDir 'node_modules\vite\bin\vite.js') build
    if ($LASTEXITCODE -ne 0) { throw 'Vite 前端建置失敗！' }

    Write-Host '[Android] 2/3 同步網頁資源至 Android 專案 (npx cap sync android)...' -ForegroundColor Cyan
    & cmd.exe /c 'npx cap sync android'
    if ($LASTEXITCODE -ne 0) { throw 'npx cap sync android 失敗！' }

    Write-Host '[Android] 3/3 編譯最新 Android APK (gradlew assembleDebug)...' -ForegroundColor Cyan
    $prevJava = $env:JAVA_HOME
    $prevGradle = $env:GRADLE_USER_HOME
    $resolvedJava = Find-JavaHome
    if ($resolvedJava) { $env:JAVA_HOME = $resolvedJava }
    $env:GRADLE_USER_HOME = 'D:\gradle_cache'

    Push-Location $AndroidDir
    try {
        & cmd.exe /c 'gradlew.bat assembleDebug --no-daemon --max-workers=1'
        if ($LASTEXITCODE -ne 0) { throw 'Gradle 編譯 Android APK 失敗！' }
    } finally {
        Pop-Location
        $env:JAVA_HOME = $prevJava
        $env:GRADLE_USER_HOME = $prevGradle
    }

    $apk = Get-ChildItem (Join-Path $AndroidDir 'app\build\outputs\apk') -Recurse -Filter '*.apk' -ErrorAction SilentlyContinue |
           Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $apk -or $apk.Length -lt 102400) {
        throw '找不到編譯完成的 Android APK！'
    }
    Write-Host "[OK] Android APK 建置完成：$($apk.FullName) ($([math]::Round($apk.Length / 1MB, 2)) MB)" -ForegroundColor Green
    return $apk.FullName
}

function Build-WindowsExeLocal {
    Write-Host "`n[Windows] 正在打包最新 Windows 電腦版安裝程式 (.exe)..." -ForegroundColor Cyan
    if (-not (Test-Path $DesktopDir)) { throw "找不到電腦版資料夾：$DesktopDir" }

    Push-Location $DesktopDir
    try {
        if (-not (Test-Path 'node_modules')) {
            Write-Host '[Windows] 首次安裝桌面端依賴套件...' -ForegroundColor Yellow
            & cmd.exe /c 'npm install'
            if ($LASTEXITCODE -ne 0) { throw 'desktop-widget npm install 失敗！' }
        }
        if (-not (Test-Path 'node_modules\.bin\electron-builder.cmd')) {
            Write-Host '[Windows] 安裝 electron-builder...' -ForegroundColor Yellow
            & cmd.exe /c 'npm install -D electron-builder'
            if ($LASTEXITCODE -ne 0) { throw 'electron-builder 安裝失敗！' }
        }

        & cmd.exe /c 'npx electron-builder --win nsis -c.win.signAndEditExecutable=false'
        if ($LASTEXITCODE -ne 0) {
            throw 'Windows .exe 打包失敗！若 LZHCard 桌面小工具正在執行，請先從右下角系統列結束後重試。'
        }
    } finally {
        Pop-Location
    }

    $distDir = if (Test-Path (Join-Path $DesktopDir 'dist-widget')) { Join-Path $DesktopDir 'dist-widget' } else { Join-Path $DesktopDir 'dist' }
    $exe = Get-ChildItem $distDir -Filter '*Setup*.exe' -ErrorAction SilentlyContinue |
           Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $exe) {
        $exe = Get-ChildItem $distDir -Filter '*.exe' -ErrorAction SilentlyContinue |
               Sort-Object LastWriteTime -Descending | Select-Object -First 1
    }
    if (-not $exe -or $exe.Length -lt 1048576) {
        throw "在 $distDir 找不到打包完成的 Windows .exe 安裝檔！"
    }
    Write-Host "[OK] Windows EXE 打包完成：$($exe.FullName) ($([math]::Round($exe.Length / 1MB, 2)) MB)" -ForegroundColor Green
    return $exe.FullName
}

function Download-AndExtractIosIpa([string]$GhExe, [string]$RepoSlug, [long]$RunId) {
    Write-Host "`n[iOS] 正在查詢 GitHub Run #$RunId 的 IPA Artifact..." -ForegroundColor Cyan
    $artifactsJson = (& $GhExe api "repos/$RepoSlug/actions/runs/$RunId/artifacts") -join "`n"
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($artifactsJson)) { throw '無法讀取 GitHub Artifacts 清單！' }

    $parsed = $artifactsJson | ConvertFrom-Json
    $artifact = @($parsed.artifacts) | Where-Object { $_.name -eq 'lzhcard-ios-ipa' -and -not $_.expired } | Select-Object -First 1
    if (-not $artifact) {
        $artifact = @($parsed.artifacts) | Where-Object { $_.name -match 'ipa' -and -not $_.expired } | Select-Object -First 1
    }
    if (-not $artifact) {
        throw "在 Run #$RunId 找不到名為 lzhcard-ios-ipa 的建置產物！"
    }

    $artifactId = $artifact.id
    Write-Host "[iOS] 正在下載包著 IPA 的 ZIP 至 D 槽：$IosZipPath ..." -ForegroundColor Cyan
    $tempZip = "$IosZipPath.downloading"
    if (Test-Path $tempZip) { Remove-Item $tempZip -Force -ErrorAction SilentlyContinue }

    $token = ((& $GhExe auth token) -join '').Trim()
    if ($LASTEXITCODE -ne 0 -or -not $token) { throw '無法取得 GitHub Auth Token，請重新執行 gh auth login。' }

    $downloadUrl = "https://api.github.com/repos/$RepoSlug/actions/artifacts/$artifactId/zip"
    & curl.exe -fL --silent --show-error `
        -H "Authorization: Bearer $token" `
        -H "Accept: application/vnd.github+json" `
        -H "X-GitHub-Api-Version: 2022-11-28" `
        -o "$tempZip" "$downloadUrl"
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $tempZip)) {
        throw '下載 lzhcard-ios-ipa.zip 失敗！'
    }

    Move-Item -Path $tempZip -Destination $IosZipPath -Force -ErrorAction Stop
    $zipInfo = Get-Item $IosZipPath -ErrorAction Stop
    Write-Host "[OK] ZIP 已直接存至 D 槽：$IosZipPath ($([math]::Round($zipInfo.Length / 1MB, 2)) MB)" -ForegroundColor Green

    Write-Host "[iOS] 正在自動解壓縮至 $IosExtractDir ..." -ForegroundColor Cyan
    if (-not (Test-Path $IosExtractDir)) {
        New-Item -ItemType Directory -Path $IosExtractDir -Force -ErrorAction Stop | Out-Null
    }
    Get-ChildItem $IosExtractDir -Filter '*.ipa' -Recurse -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue

    $oldProg = $ProgressPreference
    $ProgressPreference = 'SilentlyContinue'
    try {
        Expand-Archive -Path $IosZipPath -DestinationPath $IosExtractDir -Force -ErrorAction Stop
    } finally {
        $ProgressPreference = $oldProg
    }

    $ipaFile = Get-ChildItem $IosExtractDir -Filter '*.ipa' -Recurse -ErrorAction SilentlyContinue |
               Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $ipaFile -or $ipaFile.Length -lt 102400) {
        throw "解壓完成但在 $IosExtractDir 找不到有效的 .ipa 檔案！"
    }
    Write-Host "[OK] iOS IPA 解壓完成：$($ipaFile.FullName) ($([math]::Round($ipaFile.Length / 1MB, 2)) MB)" -ForegroundColor Green
    return $ipaFile.FullName
}

function Ensure-DriveFolder([string]$RcloneExe, [string]$FolderPath) {
    Invoke-NativeSilent $RcloneExe @('mkdir', $FolderPath) | Out-Null
}

function Upload-ToDrive([string]$RcloneExe, [string]$LocalPath, [string]$RemoteTarget, [string]$Label) {
    if (-not $LocalPath -or -not (Test-Path $LocalPath)) {
        Write-Host "[略過] $Label 檔案不存在：$LocalPath" -ForegroundColor Yellow
        return $false
    }
    $sizeMb = [math]::Round((Get-Item $LocalPath).Length / 1MB, 2)
    Write-Host "[雲端上傳] $Label ($sizeMb MB) -> $RemoteTarget" -ForegroundColor Cyan
    & $RcloneExe copyto "$LocalPath" "$RemoteTarget" --stats=5s --stats-one-line --transfers=1
    if ($LASTEXITCODE -ne 0) {
        throw "上傳 $Label 至 $RemoteTarget 失敗！"
    }
    Write-Host "[OK] 已覆蓋上傳：$RemoteTarget" -ForegroundColor Green
    return $true
}

function Copy-DriveServerSide([string]$RcloneExe, [string]$SourceRemote, [string]$DestRemote, [string]$FallbackLocalPath, [string]$Label) {
    Write-Host "[雲端秒速同步] $Label : $SourceRemote -> $DestRemote" -ForegroundColor Cyan
    & $RcloneExe copyto "$SourceRemote" "$DestRemote"
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK] 雲端伺服器端秒速同步完成：$DestRemote" -ForegroundColor Green
        return $true
    }
    Write-Host "[提示] 伺服器端複製未成功，自動切換本機覆蓋上傳保底..." -ForegroundColor Yellow
    return (Upload-ToDrive $RcloneExe $FallbackLocalPath $DestRemote $Label)
}

# ==============================================================================
# 主流程
# ==============================================================================
try {
$appVer = Get-AppVersion
Write-Section "LZHCard v$appVer 一鍵三端建置 ＋ 雲端硬碟雙軌發佈工具"

if (-not $NonInteractive) {
    Write-Host '請選擇發佈目標（直接按 Enter 預設為【正式服＋測試服全更新】）：' -ForegroundColor Yellow
    Write-Host "  [1] 🚀 正式服（推 main + staging，覆蓋 lzhcard 公開區並連帶更新 $PrivateStagingFolder）" -ForegroundColor Green
    Write-Host "  [2] 🧪 僅測試服（推 staging，只傳入私人資料夾 lzhcard/$PrivateStagingFolder）" -ForegroundColor Cyan
    $envChoice = Read-Host '輸入選項 [1/2]（預設 1）'
    if ($envChoice -eq '2') { $TargetEnv = 'staging' } else { $TargetEnv = 'prod' }
}

$isProd = ($TargetEnv -eq 'prod')
$workflowBranch = if ($isProd) { 'main' } else { 'staging' }
$envLabel = if ($isProd) { '🚀 正式服（連帶更新測試服）' } else { "🧪 測試服（私人資料夾：$PrivateStagingFolder）" }

$selectedPlatforms = @()
if (-not $SkipIos) { $selectedPlatforms += 'iOS (.ipa)' }
if (-not $SkipAndroid) { $selectedPlatforms += 'Android (.apk)' }
if (-not $SkipWindows) { $selectedPlatforms += 'Windows (.exe)' }
if ($selectedPlatforms.Count -eq 0) {
    throw '至少必須勾選一個要輸出的平台（iOS / Android / Windows）！'
}

Write-Host "  發佈目標         : $envLabel" -ForegroundColor White
Write-Host "  GitHub 建置分支  : $workflowBranch" -ForegroundColor Gray
Write-Host "  輸出平台         : $($selectedPlatforms -join ' + ')" -ForegroundColor Gray
Write-Host "  iOS ZIP / 解壓   : $IosZipPath -> $IosExtractDir" -ForegroundColor Gray

# 1. 確保工具與授權就緒
Write-Section '步驟 1/6：檢查 GitHub CLI (gh) 與 rclone 雲端授權'
$ghExe = if (-not $SkipIos) { Ensure-GhCli } else { $null }
$rcloneExe = if (-not $SkipUpload) { Ensure-RcloneCli } else { $null }
if ($ghExe) { Write-Host "[OK] gh     : $ghExe" -ForegroundColor Green }
if ($rcloneExe) { Write-Host "[OK] rclone : $rcloneExe" -ForegroundColor Green }

if (-not $SkipIos) {
    $ghCheck = Invoke-NativeSilent $ghExe @('auth', 'status')
    if ($ghCheck.ExitCode -ne 0) {
        if ($NonInteractive) {
            throw '本機 GitHub CLI (gh) 尚未登入，請先於電腦上手動點一次「一鍵建置並上傳雲端硬碟.bat」完成瀏覽器授權！'
        }
        Write-Host "`n[首次設定] 尚未登入 GitHub CLI，即將開啟瀏覽器完成一次性授權..." -ForegroundColor Yellow
        Write-Host '  ※ 畫面會顯示一組 8 碼一次性驗證碼，按 Enter 開啟瀏覽器貼上並按 Authorize 即可（只需做一次）。' -ForegroundColor Gray
        & $ghExe auth login --hostname github.com --git-protocol https --web
        if ($LASTEXITCODE -ne 0) { throw 'GitHub CLI 登入未完成，已中止流程。' }
    }
    Write-Host '[OK] GitHub CLI 登入狀態正常！' -ForegroundColor Green
}

if (-not $SkipUpload) {
    $remotesRes = Invoke-NativeSilent $rcloneExe @('listremotes')
    $remotes = $remotesRes.Output
    if ($remotes -notmatch "(?m)^${DriveRemote}:$") {
        if ($NonInteractive) {
            throw "本機 rclone 尚未連結 Google 雲端硬碟 ($DriveRemote)，請先於電腦上完成一次授權！"
        }
        Write-Host "`n[首次設定] 尚未連結 Google 雲端硬碟 ($DriveRemote)，即將開啟瀏覽器完成 Google 帳號授權..." -ForegroundColor Yellow
        Write-Host '  ※ 瀏覽器開啟後選擇您的 Google 帳號並點「允許」即可（只需做一次）。' -ForegroundColor Gray
        & $rcloneExe config create $DriveRemote drive scope=drive config_is_local=true
        if ($LASTEXITCODE -ne 0) { throw 'rclone Google 雲端硬碟授權未完成，已中止流程。' }
    }
    Write-Host "[OK] Google 雲端硬碟 ($DriveRemote) 授權正常！" -ForegroundColor Green
}

# 2. Git 同步（支援自動日期 commit、測試服推 staging、正式服同步推 main + staging）
$repoSlug = Get-GitHubRepoSlug
Write-Host "[資訊] GitHub 儲存庫：$repoSlug" -ForegroundColor Gray

if (-not $SkipPush) {
    Write-Section "步驟 2/6：同步本機程式碼至 GitHub ($envLabel)"
    $dirty = (Invoke-NativeSilent 'git' @('status', '--porcelain')).Output
    $finalCommitMsg = if ([string]::IsNullOrWhiteSpace($CommitMessage)) {
        Get-Date -Format 'yyyy-MM-dd HH:mm'
    } else {
        $CommitMessage.Trim()
    }

    $doPush = $true
    if ($dirty -and -not $NonInteractive) {
        Write-Host '[偵測] 本機有以下尚未提交的變更：' -ForegroundColor Yellow
        git status -s
        $userMsg = Read-Host "輸入 Commit 說明（直接按 Enter 自動填入日期：$finalCommitMsg ｜ 輸入 s 略過推送）"
        if ($userMsg -in @('s', 'S')) {
            $doPush = $false
        } elseif (-not [string]::IsNullOrWhiteSpace($userMsg)) {
            $finalCommitMsg = $userMsg.Trim()
        }
    }

    if ($doPush) {
        if ($dirty) {
            Write-Host "[*] 正在提交本機變更：$finalCommitMsg" -ForegroundColor Cyan
            git add -A
            $stagedCheck = Invoke-NativeSilent 'git' @('diff', '--cached', '--quiet')
            if ($stagedCheck.ExitCode -ne 0) {
                git commit -m "$finalCommitMsg"
                if ($LASTEXITCODE -ne 0) { throw 'git commit 失敗！' }
            }
        }
        if ($isProd) {
            Write-Host '[*] 正式服模式：同步推送至 origin/main 與 origin/staging...' -ForegroundColor Cyan
            git push origin HEAD:refs/heads/main
            if ($LASTEXITCODE -ne 0) { throw 'git push origin main 失敗！' }
            git push origin HEAD:refs/heads/staging
            if ($LASTEXITCODE -ne 0) {
                git push --force-with-lease origin HEAD:refs/heads/staging
                if ($LASTEXITCODE -ne 0) { throw 'git push origin staging 失敗！' }
            }
            Write-Host '[OK] 已同步更新 GitHub main 與 staging 分支！' -ForegroundColor Green
        } else {
            Write-Host '[*] 測試服模式：僅推送至 origin/staging（不動正式服 main）...' -ForegroundColor Cyan
            git push origin HEAD:refs/heads/staging
            if ($LASTEXITCODE -ne 0) { throw 'git push origin staging 失敗！' }
            Write-Host '[OK] 已更新 GitHub staging 分支！' -ForegroundColor Green
        }
    } else {
        Write-Host "[提示] 已略過 git push，將直接使用遠端 $workflowBranch 建置。" -ForegroundColor Yellow
    }
}

# 3. 觸發 GitHub Actions iOS IPA 建置（同時保留空檔給本機平行編譯）
$iosRunId = 0
if (-not $SkipIos) {
    if ($AttachRunId -gt 0) {
        $iosRunId = $AttachRunId
        Write-Section "步驟 3/6：接軌已啟動之 GitHub Actions iOS 建置 Run #$iosRunId"
        Write-Host "[OK] 直接接軌既有的 GitHub iOS 雲端建置 Run #$iosRunId" -ForegroundColor Green
        Write-Host "     即時進度網址：https://github.com/$repoSlug/actions/runs/$iosRunId" -ForegroundColor Gray
    } else {
        Write-Section "步驟 3/6：觸發 GitHub Actions 雲端建置 iOS IPA ($WorkflowFile @ $workflowBranch)"
        $iosRunId = Start-IosWorkflowRun -GhExe $ghExe -RepoSlug $repoSlug -WfFile $WorkflowFile -Branch $workflowBranch
    }
}

# 4. 本機平行打包 Android APK / Windows EXE（以及可選同步部署 Firebase Hosting）
$apkPath = $null
$exePath = $null
Write-Section '步驟 4/6：本機同步建置已勾選之 Android / Windows 安裝包'

if (-not $SkipAndroid) {
    if ($ReuseLocalBuilds) {
        $apkPath = Find-LatestLocalApk
        if ($apkPath) {
            Write-Host "[OK] 沿用甫建置完成的 Android APK：$apkPath ($([math]::Round((Get-Item $apkPath).Length / 1MB, 2)) MB)" -ForegroundColor Green
        }
    }
    if (-not $apkPath) { $apkPath = Build-AndroidApkLocal }
}
if (-not $SkipWindows) {
    if ($ReuseLocalBuilds) {
        $exePath = Find-LatestLocalExe
        if ($exePath) {
            Write-Host "[OK] 沿用甫建置完成的 Windows EXE：$exePath ($([math]::Round((Get-Item $exePath).Length / 1MB, 2)) MB)" -ForegroundColor Green
        }
    }
    if (-not $exePath) { $exePath = Build-WindowsExeLocal }
}

if ($DeployHosting) {
    Write-Host "`n[Hosting] 同步部署 Firebase Hosting ($TargetEnv)..." -ForegroundColor Cyan
    & cmd.exe /c 'firebase hosting:channel:deploy staging --project flashcards-5f514 --expires 30d --non-interactive'
    if ($isProd) {
        & cmd.exe /c 'firebase deploy --only hosting --project flashcards-5f514 --non-interactive'
    }
}

# 5. 等待 GitHub iOS 建置完成（若遇 GitHub macOS 機房暫時排隊滿載則自動重試最多 2 次）-> 下載 ZIP 到 D 槽 -> 自動解壓
$ipaPath = $null
if (-not $SkipIos -and $iosRunId -gt 0) {
    Write-Section "步驟 5/6：接軌等待 GitHub iOS Run #$iosRunId 完成並下載解壓至 D 槽"
    $maxIosAttempts = 3
    $iosSucceeded = $false
    for ($attempt = 1; $attempt -le $maxIosAttempts; $attempt++) {
        & $ghExe run watch $iosRunId --repo $repoSlug --exit-status --interval 10
        if ($LASTEXITCODE -eq 0) {
            $iosSucceeded = $true
            break
        }
        $isCapacity = Test-RunWasRunnerCapacityTimeout -GhExe $ghExe -RepoSlug $repoSlug -RunId $iosRunId
        if ($isCapacity -and $attempt -lt $maxIosAttempts) {
            Write-Host "`n[自動重試 $attempt/$($maxIosAttempts - 1)] GitHub macOS 雲端主機暫時排隊滿載未配發機台（非程式錯誤），15 秒後自動重新觸發建置..." -ForegroundColor Yellow
            Start-Sleep -Seconds 15
            $iosRunId = Start-IosWorkflowRun -GhExe $ghExe -RepoSlug $repoSlug -WfFile $WorkflowFile -Branch $workflowBranch
        } else {
            break
        }
    }
    if (-not $iosSucceeded) {
        throw "GitHub iOS 建置 Run #$iosRunId 失敗（請至 https://github.com/$repoSlug/actions/runs/$iosRunId 查看狀態）。"
    }
    $ipaPath = Download-AndExtractIosIpa -GhExe $ghExe -RepoSlug $repoSlug -RunId $iosRunId
}

# 6. 依正式服／測試服規則自動覆蓋上傳 Google 雲端硬碟
if (-not $SkipUpload) {
    Write-Section "步驟 6/6：依【$envLabel】規則覆蓋上傳至 Google 雲端硬碟"

    $privateBase = "${DriveRemote}:${DriveRoot}/${PrivateStagingFolder}"
    $publicBase = "${DriveRemote}:${DriveRoot}"

    # 自動確保私人測試資料夾「你看不到我」底下的子資料夾存在（絕不動其他檔案）
    Ensure-DriveFolder $rcloneExe "${privateBase}/蘋果"
    Ensure-DriveFolder $rcloneExe "${privateBase}/安卓"
    if (-not $SkipWindows) {
        Ensure-DriveFolder $rcloneExe "${privateBase}/Windows電腦"
    }

    if ($isProd) {
        # 正式服模式：先更新公開正式區，再連帶更新私人測試區「你看不到我」
        Ensure-DriveFolder $rcloneExe "${publicBase}/蘋果"
        Ensure-DriveFolder $rcloneExe "${publicBase}/安卓"
        if (-not $SkipWindows) { Ensure-DriveFolder $rcloneExe "${publicBase}/Windows電腦" }

        if ($ipaPath) {
            Upload-ToDrive $rcloneExe $ipaPath "${publicBase}/蘋果/LZHCard-iOS.ipa" '正式服 🍎 iOS (.ipa)' | Out-Null
            Copy-DriveServerSide $rcloneExe "${publicBase}/蘋果/LZHCard-iOS.ipa" "${privateBase}/蘋果/LZHCard-iOS.ipa" $ipaPath '測試服同步 🍎 iOS (.ipa)' | Out-Null
        }
        if ($apkPath) {
            Upload-ToDrive $rcloneExe $apkPath "${publicBase}/安卓/LZHCard-Android.apk" '正式服 🤖 Android (.apk)' | Out-Null
            Copy-DriveServerSide $rcloneExe "${publicBase}/安卓/LZHCard-Android.apk" "${privateBase}/安卓/LZHCard-Android.apk" $apkPath '測試服同步 🤖 Android (.apk)' | Out-Null
        }
        if ($exePath) {
            Upload-ToDrive $rcloneExe $exePath "${publicBase}/Windows電腦/LZHCard-Windows-Setup.exe" '正式服 🪟 Windows (.exe)' | Out-Null
            Copy-DriveServerSide $rcloneExe "${publicBase}/Windows電腦/LZHCard-Windows-Setup.exe" "${privateBase}/Windows電腦/LZHCard-Windows-Setup.exe" $exePath '測試服同步 🪟 Windows (.exe)' | Out-Null
        }
    } else {
        # 測試服模式：只傳入「你看不到我」私人資料夾，絕不覆蓋正式服公開區！
        if ($ipaPath) {
            Upload-ToDrive $rcloneExe $ipaPath "${privateBase}/蘋果/LZHCard-iOS.ipa" "測試服($PrivateStagingFolder) 🍎 iOS (.ipa)" | Out-Null
        }
        if ($apkPath) {
            Upload-ToDrive $rcloneExe $apkPath "${privateBase}/安卓/LZHCard-Android.apk" "測試服($PrivateStagingFolder) 🤖 Android (.apk)" | Out-Null
        }
        if ($exePath) {
            Upload-ToDrive $rcloneExe $exePath "${privateBase}/Windows電腦/LZHCard-Windows-Setup.exe" "測試服($PrivateStagingFolder) 🪟 Windows (.exe)" | Out-Null
        }
    }

    Write-Host "`n[*] 驗證雲端硬碟最新檔案清單：" -ForegroundColor Cyan
    $verifyPaths = if ($isProd) {
        @("${publicBase}/蘋果", "${publicBase}/安卓", "${publicBase}/Windows電腦", "${privateBase}/蘋果", "${privateBase}/安卓", "${privateBase}/Windows電腦")
    } else {
        @("${privateBase}/蘋果", "${privateBase}/安卓", "${privateBase}/Windows電腦")
    }
    foreach ($vp in $verifyPaths) {
        Write-Host "  📁 $vp" -ForegroundColor Yellow
        $lsRes = Invoke-NativeSilent $rcloneExe @('lsl', $vp)
        if ($lsRes.Output) {
            $lsRes.Output -split "`n" | ForEach-Object { Write-Host "     $_" -ForegroundColor Gray }
        }
    }
}

Write-Section "✅ LZHCard v$appVer [$TargetEnv] 建置與雲端硬碟上架全部完成！"
if ($ipaPath) { Write-Host "  🍎 iOS ZIP / IPA : $IosZipPath -> $ipaPath" -ForegroundColor White }
if ($apkPath) { Write-Host "  🤖 Android APK   : $apkPath" -ForegroundColor White }
if ($exePath) { Write-Host "  🪟 Windows EXE   : $exePath" -ForegroundColor White }
} catch {
    Write-Host "`n[錯誤] $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
