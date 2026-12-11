[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Set-Location D:\lzhcard

function Find-Adb {
    $cmd = Get-Command adb -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $candidates = @(
        "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe",
        "D:\Android\Sdk\platform-tools\adb.exe",
        "C:\Android\platform-tools\adb.exe",
        "$env:USERPROFILE\AppData\Local\Android\Sdk\platform-tools\adb.exe"
    )
    foreach ($p in $candidates) {
        if (Test-Path $p) { return $p }
    }
    return $null
}

function Find-Sideloadly {
    $dir = Join-Path $env:LOCALAPPDATA "Sideloadly"
    $candidates = @(
        (Join-Path $dir "sideloadly.exe"),
        (Join-Path $dir "Sideloadly.exe"),
        "C:\Program Files\Sideloadly\sideloadly.exe"
    )
    foreach ($p in $candidates) {
        if (Test-Path $p) { return $p }
    }
    if (Test-Path $dir) {
        $exe = Get-ChildItem $dir -Filter "*sideload*.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($exe) { return $exe.FullName }
    }
    return $null
}

function Find-LatestApk {
    $paths = @(
        "D:\lzhcard\android\app\build\outputs\apk\debug\app-debug.apk",
        "D:\lzhcard\android\app\build\outputs\apk\release\app-release.apk"
    )
    foreach ($p in $paths) {
        if (Test-Path $p) { return $p }
    }
    return $null
}

function Expand-IosZipIfPresent {
    $zipCandidates = @(
        "D:\lzhcard-ios-ipa.zip",
        (Join-Path $env:USERPROFILE "Downloads\lzhcard-ios-ipa.zip")
    )
    $zipPath = $null
    foreach ($zp in $zipCandidates) {
        if (Test-Path $zp) {
            $zipPath = $zp
            break
        }
    }
    if (-not $zipPath) { return $false }

    $targetDir = "D:\lzhcard-ios-ipa"
    Write-Host "`n[*] 偵測到壓縮檔：$zipPath，正在自動解壓縮至 $targetDir ..." -ForegroundColor Cyan
    try {
        if (-not (Test-Path $targetDir)) {
            New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
        }
        # 先清理舊的 .ipa 避免與新版混淆
        Get-ChildItem $targetDir -Filter "*.ipa" -Recurse -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue

        $oldProgress = $ProgressPreference
        $ProgressPreference = 'SilentlyContinue'
        try {
            Expand-Archive -Path $zipPath -DestinationPath $targetDir -Force
        } finally {
            $ProgressPreference = $oldProgress
        }

        # 驗證解壓後確實找到有效的 .ipa 檔案
        $extractedIpa = Get-ChildItem $targetDir -Filter "*.ipa" -Recurse -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if ($extractedIpa -and $extractedIpa.Length -gt 10240) {
            Write-Host "[OK] 已成功解壓並找到 IPA：$($extractedIpa.FullName)" -ForegroundColor Green
            try {
                Remove-Item -Path $zipPath -Force
                Write-Host "[OK] 已自動刪除原壓縮檔：$zipPath（保持磁碟整潔）" -ForegroundColor Green
            } catch {
                Write-Host "[提示] 解壓成功，但原壓縮檔正被其他程式鎖定，稍後可手動刪除：$zipPath" -ForegroundColor Yellow
            }
            return $true
        } else {
            Write-Host "[警告] 已解壓縮，但在壓縮檔內找不到有效的 .ipa 檔案，已保留原壓縮檔：$zipPath" -ForegroundColor Yellow
            return $false
        }
    } catch {
        Write-Host "[錯誤] 自動解壓縮 $zipPath 失敗：$($_.Exception.Message)" -ForegroundColor Red
        Write-Host "    原壓縮檔已安全保留，未刪除。" -ForegroundColor Yellow
        return $false
    }
}

function Find-LatestIpa {
    # 每次尋找 IPA 前，先檢查是否有新下載的 D:\lzhcard-ios-ipa.zip 並自動解壓
    Expand-IosZipIfPresent | Out-Null

    $ipaDir = "D:\lzhcard-ios-ipa"
    if (Test-Path $ipaDir) {
        $f = Get-ChildItem $ipaDir -Filter "*.ipa" -Recurse -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if ($f) { return $f.FullName }
    }
    return $null
}

function Build-AndroidApk {
    Write-Host "`n[*] 同步最新網頁資源到 Android 專案 (cap sync android)..." -ForegroundColor Cyan
    cmd /c "npx cap sync android"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[錯誤] npx cap sync android 失敗！" -ForegroundColor Red
        return $false
    }
    Write-Host "[*] 開始編譯 Android APK (Gradle)..." -ForegroundColor Cyan
    Push-Location "D:\lzhcard\android"
    $env:JAVA_HOME = "C:\Program Files\Android\openjdk\jdk-21.0.8"
    $env:GRADLE_USER_HOME = "D:\gradle_cache"
    cmd /c "gradlew.bat assembleDebug --no-daemon --max-workers=1"
    $ok = ($LASTEXITCODE -eq 0)
    Pop-Location
    return $ok
}

function Install-AndroidApk([string]$apkPath) {
    $adb = Find-Adb
    if (-not $adb) {
        Write-Host "[錯誤] 找不到 adb.exe！請確認已安裝 Android Studio / Android SDK Platform-Tools。" -ForegroundColor Red
        Write-Host "APK 已備妥於：$apkPath" -ForegroundColor Yellow
        return
    }
    Write-Host "`n[*] 偵測連接中的 Android 手機／平板..." -ForegroundColor Cyan
    & $adb start-server | Out-Null
    $lines = & $adb devices | Select-Object -Skip 1 | Where-Object { $_ -match "\s+device$" }
    if (-not $lines -or $lines.Count -eq 0) {
        Write-Host "[!] 未偵測到已授權的 Android 裝置！" -ForegroundColor Yellow
        Write-Host "    請確認：1) 手機／平板已用傳輸線接上電腦  2) 已開啟「開發人員選項 → USB 偵錯」  3) 裝置畫面點選「一律允許這台電腦」" -ForegroundColor Yellow
        return
    }
    foreach ($line in $lines) {
        $serial = ($line -split "\s+")[0]
        $model = (& $adb -s $serial shell getprop ro.product.model 2>$null).Trim()
        Write-Host "[*] 正在安裝到 Android 裝置：$model ($serial)..." -ForegroundColor Cyan
        & $adb -s $serial install -r -d "$apkPath"
        if ($LASTEXITCODE -eq 0) {
            Write-Host "[OK] 已成功安裝 LZHCard 到 $model！正在自動啟動 App..." -ForegroundColor Green
            & $adb -s $serial shell monkey -p com.lzhcard.app -c android.intent.category.LAUNCHER 1 2>$null | Out-Null
        } else {
            Write-Host "[錯誤] 安裝失敗，請確認裝置螢幕已解鎖且允許 USB 安裝。" -ForegroundColor Red
        }
    }
}

function Install-IosWithSideloadly {
    $sl = Find-Sideloadly
    $ipa = Find-LatestIpa
    if (-not $ipa) {
        Write-Host "[!] 找不到 .ipa 檔案（已自動檢查 D:\lzhcard-ios-ipa.zip 與 D:\lzhcard-ios-ipa\*.ipa）。" -ForegroundColor Yellow
        return
    }
    Write-Host "`n[OK] 找到最新 iOS IPA：$ipa" -ForegroundColor Green
    if (-not $sl) {
        Write-Host "[!] 找不到 Sideloadly（檢查路徑：$env:LOCALAPPDATA\Sideloadly），改幫您開啟 IPA 資料夾。" -ForegroundColor Yellow
        Start-Process explorer.exe "/select,`"$ipa`""
        return
    }
    Write-Host "[*] 正在啟動 Sideloadly 並自動載入 IPA（接上 iPhone / iPad 後點 Start 即可安裝）..." -ForegroundColor Cyan
    Set-Clipboard -Value $ipa
    Start-Process -FilePath $sl -ArgumentList "`"$ipa`""
    Start-Process explorer.exe "/select,`"$ipa`""
    Write-Host "[提示] IPA 路徑已自動複製到剪貼簿，並已開啟 Sideloadly 與檔案位置，直接拖進或點 Start 即可完成安裝！" -ForegroundColor Green
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  LZHCard 一鍵安裝到手機 / 平板工具 (Android & iOS)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
if (Test-Path "D:\lzhcard-ios-ipa.zip") {
    Write-Host "  📦 已偵測到 D:\lzhcard-ios-ipa.zip（選 [3] 或 [4] 將自動解壓並清理原壓縮檔）" -ForegroundColor Green
}
Write-Host ""
Write-Host "  [1] 重新打包最新版 Android APK 並自動安裝到已連接的手機／平板" -ForegroundColor White
Write-Host "  [2] 直接安裝現有 Android APK（免重新編譯，速度最快）" -ForegroundColor White
Write-Host "  [3] 自動解壓 D:\lzhcard-ios-ipa.zip 並用 Sideloadly 安裝至 iPhone／iPad" -ForegroundColor White
Write-Host "  [4] 同時安裝 Android（免重編）＋ 自動解壓並開啟 iOS Sideloadly" -ForegroundColor White
Write-Host ""
$choice = Read-Host "請輸入選項 (1 / 2 / 3 / 4，預設 1)"
if ([string]::IsNullOrWhiteSpace($choice)) { $choice = "1" }

switch ($choice.Trim()) {
    "1" {
        if (Build-AndroidApk) {
            $apk = Find-LatestApk
            if ($apk) { Install-AndroidApk $apk }
        }
    }
    "2" {
        $apk = Find-LatestApk
        if (-not $apk) {
            Write-Host "[!] 尚未找到已打包的 APK，改為立即為您重新打包..." -ForegroundColor Yellow
            if (Build-AndroidApk) { $apk = Find-LatestApk }
        }
        if ($apk) { Install-AndroidApk $apk }
    }
    "3" {
        Install-IosWithSideloadly
    }
    "4" {
        $apk = Find-LatestApk
        if ($apk) { Install-AndroidApk $apk } else { Write-Host "[!] 尚無現成 APK，請先選 [1] 打包。" -ForegroundColor Yellow }
        Install-IosWithSideloadly
    }
    default {
        Write-Host "無效選項。" -ForegroundColor Yellow
    }
}

Write-Host ""
Read-Host "執行結束，按 Enter 關閉視窗"
