@echo off
chcp 65001 >nul
title LZHCard — 電腦終端機接手 Antigravity 同對話 (agy CLI)
set "AGY_BIN=%LOCALAPPDATA%\agy\bin\agy.exe"
set "PATH=%LOCALAPPDATA%\agy\bin;%PATH%"
cd /d "D:\lzhcard"

if not exist "%AGY_BIN%" (
    echo [錯誤] 尚未在本機找到官方 agy CLI：%AGY_BIN%
    echo 請於 PowerShell 執行：irm https://antigravity.google/cli/install.ps1 ^| iex
    pause
    exit /b 1
)

echo ==================================================================
echo   LZHCard 官方 Antigravity CLI 電腦端接手工具
echo   工作目錄：D:\lzhcard
echo ==================================================================
echo   1. 直接按 Enter：立即接續手機／電腦最近一條同對話（--continue）
echo   2. 貼上對話 ID 後按 Enter：接手指定對話（--conversation ID）
echo   3. 輸入 list 後按 Enter：進入互動選單挑選全部對話（/resume）
echo ==================================================================
echo.
set /p "TARGET_ID=請輸入對話 ID（留空接續最新對話）："

if /i "%TARGET_ID%"=="list" (
    "%AGY_BIN%" --dangerously-skip-permissions
    goto :eof
)
if "%TARGET_ID%"=="" (
    "%AGY_BIN%" --continue --dangerously-skip-permissions
) else (
    "%AGY_BIN%" --conversation "%TARGET_ID%" --dangerously-skip-permissions
)
