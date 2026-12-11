# LZHCard v15.4 — 四大生態（Web / Android / iOS / Windows）Logo 與啟動封面統一生成器 + .bat CRLF 修復器
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$root = "D:\lzhcard"
$srcLogoPath = Join-Path $root "www\images\logo.png"
if (-not (Test-Path $srcLogoPath)) {
    throw "找不到標準 Logo 來源檔：$srcLogoPath"
}

Write-Host "=== [1/5] 修復 D:\lzhcard 內所有 .bat 檔為標準 Windows CRLF (消除 'nul' / 'd' 錯誤) ===" -ForegroundColor Cyan
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
Get-ChildItem -Path $root -Filter "*.bat" | ForEach-Object {
    $raw = [System.IO.File]::ReadAllText($_.FullName, [System.Text.Encoding]::UTF8)
    if ($raw.Length -gt 0 -and [int]$raw[0] -eq 0xFEFF) { $raw = $raw.Substring(1) }
    $norm = ($raw -replace "`r`n", "`n" -replace "`r", "`n")
    $crlf = ($norm -split "`n") -join "`r`n"
    if (-not $crlf.EndsWith("`r`n")) { $crlf += "`r`n" }
    [System.IO.File]::WriteAllText($_.FullName, $crlf, $utf8NoBom)
    Write-Host "  [CRLF OK] $($_.Name)" -ForegroundColor Green
}

$srcBytes = [System.IO.File]::ReadAllBytes($srcLogoPath)
$srcMs = New-Object System.IO.MemoryStream(,$srcBytes)
$srcImg = [System.Drawing.Image]::FromStream($srcMs)

function New-RoundedRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $path.AddArc($x, $y, $d, $d, 180, 90)
    $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
    $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
    $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    return $path
}

function Save-ResizedPng([string]$outPath, [int]$size, [switch]$RoundMask, [float]$InnerScale = 1.0, [string]$BgHex = "") {
    $dir = Split-Path -Parent $outPath
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    if ($BgHex) {
        $g.Clear([System.Drawing.ColorTranslator]::FromHtml($BgHex))
    } else {
        $g.Clear([System.Drawing.Color]::Transparent)
    }

    if ($RoundMask) {
        $clip = New-Object System.Drawing.Drawing2D.GraphicsPath
        $clip.AddEllipse(0, 0, $size, $size)
        $g.SetClip($clip)
        $g.DrawImage($srcImg, 0, 0, $size, $size)
        $clip.Dispose()
    } else {
        $drawSize = [int][Math]::Round($size * $InnerScale)
        $offset = [int][Math]::Round(($size - $drawSize) / 2.0)
        $g.DrawImage($srcImg, $offset, $offset, $drawSize, $drawSize)
    }

    $g.Dispose()
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
}

function Save-SplashPng([string]$outPath, [int]$width, [int]$height, [bool]$isDark) {
    $dir = Split-Path -Parent $outPath
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    $bmp = New-Object System.Drawing.Bitmap($width, $height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

    $bgColor = if ($isDark) { [System.Drawing.ColorTranslator]::FromHtml("#000000") } else { [System.Drawing.ColorTranslator]::FromHtml("#F2F2F7") }
    $g.Clear($bgColor)

    $minDim = [Math]::Min($width, $height)
    $logoSize = [int][Math]::Max(64, [Math]::Round($minDim * 0.24))
    $x = [int][Math]::Round(($width - $logoSize) / 2.0)
    $y = [int][Math]::Round(($height - $logoSize) / 2.0)
    $radius = [float]($logoSize * 0.225)

    $clipPath = New-RoundedRectPath $x $y $logoSize $logoSize $radius
    $g.SetClip($clipPath)
    $g.DrawImage($srcImg, $x, $y, $logoSize, $logoSize)
    $g.ResetClip()
    $clipPath.Dispose()

    $g.Dispose()
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
}

function Save-MultiSizeIco([string]$outPath, [int[]]$sizes) {
    $dir = Split-Path -Parent $outPath
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }

    $pngEntries = New-Object System.Collections.Generic.List[byte[]]
    foreach ($s in $sizes) {
        $bmp = New-Object System.Drawing.Bitmap($s, $s, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.Clear([System.Drawing.Color]::Transparent)
        $clip = New-RoundedRectPath 0 0 $s $s ([float]($s * 0.225))
        $g.SetClip($clip)
        $g.DrawImage($srcImg, 0, 0, $s, $s)
        $g.ResetClip()
        $clip.Dispose()
        $g.Dispose()
        $ms = New-Object System.IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        $pngEntries.Add($ms.ToArray())
        $ms.Dispose()
        $bmp.Dispose()
    }

    $fs = [System.IO.File]::Open($outPath, [System.IO.FileMode]::Create)
    $bw = New-Object System.IO.BinaryWriter($fs)
    # ICONDIR header (6 bytes)
    $bw.Write([UInt16]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]$sizes.Count)

    $offset = 6 + (16 * $sizes.Count)
    for ($i = 0; $i -lt $sizes.Count; $i++) {
        $sz = $sizes[$i]
        $data = $pngEntries[$i]
        $wByte = if ($sz -ge 256) { [byte]0 } else { [byte]$sz }
        $bw.Write($wByte)
        $bw.Write($wByte)
        $bw.Write([byte]0)
        $bw.Write([byte]0)
        $bw.Write([UInt16]1)
        $bw.Write([UInt16]32)
        $bw.Write([UInt32]$data.Length)
        $bw.Write([UInt32]$offset)
        $offset += $data.Length
    }
    foreach ($data in $pngEntries) {
        $bw.Write($data)
    }
    $bw.Flush()
    $bw.Dispose()
    $fs.Dispose()
}

Write-Host "=== [2/5] 更新 Web / PWA 圖示 ===" -ForegroundColor Cyan
Save-ResizedPng (Join-Path $root "www\images\favicon-32.png") 32
Save-ResizedPng (Join-Path $root "www\images\apple-touch-icon.png") 180
Save-ResizedPng (Join-Path $root "www\images\icon-192.png") 192
Save-ResizedPng (Join-Path $root "www\images\icon-512.png") 512

Write-Host "=== [3/5] 更新 iOS 1024px AppIcon 與極簡自適應啟動封面 (assets/) ===" -ForegroundColor Cyan
Save-ResizedPng (Join-Path $root "assets\icon.png") 1024
Save-ResizedPng (Join-Path $root "assets\icon-only.png") 1024
Save-SplashPng (Join-Path $root "assets\splash.png") 2732 2732 $false
Save-SplashPng (Join-Path $root "assets\splash-dark.png") 2732 2732 $true

Write-Host "=== [4/5] 更新 Android 全套 mipmap 圖示與 drawable 亮／暗啟動封面 ===" -ForegroundColor Cyan
$resRoot = Join-Path $root "android\app\src\main\res"
if (Test-Path $resRoot) {
    Get-ChildItem -Path $resRoot -Directory | ForEach-Object {
        $dirName = $_.Name
        $dirFull = $_.FullName
        if ($dirName -like "mipmap-*") {
            foreach ($file in @("ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png", "ic_launcher_background.png")) {
                $target = Join-Path $dirFull $file
                if (Test-Path $target) {
                    $curBytes = [System.IO.File]::ReadAllBytes($target)
                    $curMs = New-Object System.IO.MemoryStream(,$curBytes)
                    $curImg = [System.Drawing.Image]::FromStream($curMs)
                    $dim = $curImg.Width
                    $curImg.Dispose()
                    $curMs.Dispose()

                    if ($file -eq "ic_launcher_round.png") {
                        Save-ResizedPng $target $dim -RoundMask
                    } elseif ($file -eq "ic_launcher_foreground.png") {
                        Save-ResizedPng $target $dim -InnerScale 0.68 -BgHex "#007AFF"
                    } elseif ($file -eq "ic_launcher_background.png") {
                        $bgBmp = New-Object System.Drawing.Bitmap($dim, $dim)
                        $bgG = [System.Drawing.Graphics]::FromImage($bgBmp)
                        $bgG.Clear([System.Drawing.ColorTranslator]::FromHtml("#007AFF"))
                        $bgG.Dispose()
                        $bgBmp.Save($target, [System.Drawing.Imaging.ImageFormat]::Png)
                        $bgBmp.Dispose()
                    } else {
                        Save-ResizedPng $target $dim
                    }
                }
            }
        } elseif ($dirName -like "drawable*") {
            $splashTarget = Join-Path $dirFull "splash.png"
            if (Test-Path $splashTarget) {
                $curBytes = [System.IO.File]::ReadAllBytes($splashTarget)
                $curMs = New-Object System.IO.MemoryStream(,$curBytes)
                $curImg = [System.Drawing.Image]::FromStream($curMs)
                $sw = $curImg.Width
                $sh = $curImg.Height
                $curImg.Dispose()
                $curMs.Dispose()
                $isNight = $dirName -like "*night*"
                Save-SplashPng $splashTarget $sw $sh $isNight
            }
        }
    }
    Write-Host "  [Android OK] 全套 mipmap 與 drawable 啟動封面已同步更新" -ForegroundColor Green

    # 4b. 產生純白去背高解析 Android 通知狀態列小圖示 ic_stat_lzhcard.png（從 logo.png 白狐剪影擷取）
    function Save-AndroidStatIcon([string]$outPath, [int]$dim) {
        $dir = Split-Path -Parent $outPath
        if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
        $tmp = New-Object System.Drawing.Bitmap($dim, $dim, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $tg = [System.Drawing.Graphics]::FromImage($tmp)
        $tg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $tg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $tg.DrawImage($srcImg, 0, 0, $dim, $dim)
        $tg.Dispose()
        for ($py = 0; $py -lt $dim; $py++) {
            for ($px = 0; $px -lt $dim; $px++) {
                $c = $tmp.GetPixel($px, $py)
                # 白色狐狸主體轉純白不透明，藍底轉全透明
                if ($c.R -ge 150 -and $c.G -ge 150 -and $c.B -ge 150) {
                    $alpha = [int][Math]::Min(255, [Math]::Round((($c.R + $c.G) / 2.0 - 120.0) * 2.2))
                    if ($alpha -lt 0) { $alpha = 0 }
                    $tmp.SetPixel($px, $py, [System.Drawing.Color]::FromArgb($alpha, 255, 255, 255))
                } else {
                    $tmp.SetPixel($px, $py, [System.Drawing.Color]::FromArgb(0, 255, 255, 255))
                }
            }
        }
        $tmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
        $tmp.Dispose()
    }
    Save-AndroidStatIcon (Join-Path $resRoot "drawable\ic_stat_lzhcard.png") 96
    Save-AndroidStatIcon (Join-Path $resRoot "drawable-xhdpi\ic_stat_lzhcard.png") 48
    Save-AndroidStatIcon (Join-Path $resRoot "drawable-xxhdpi\ic_stat_lzhcard.png") 72
    Save-AndroidStatIcon (Join-Path $resRoot "drawable-xxxhdpi\ic_stat_lzhcard.png") 96
    Write-Host "  [Android OK] 通知小圖示 ic_stat_lzhcard.png (96px/xhdpi/xxhdpi/xxxhdpi) 已從新版簡約狐狸 Logo 重製" -ForegroundColor Green
}

Write-Host "=== [5/5] 更新 Windows Electron (desktop-widget/build/icon.ico & icon.png) ===" -ForegroundColor Cyan
Save-ResizedPng (Join-Path $root "desktop-widget\build\icon.png") 512
Save-MultiSizeIco (Join-Path $root "desktop-widget\build\icon.ico") @(16, 32, 48, 64, 128, 256)

$srcImg.Dispose()
$srcMs.Dispose()
Write-Host "=== 全部完成：Web / Android / iOS / Windows Logo、啟動封面與 .bat CRLF 已全面同步！ ===" -ForegroundColor Green
