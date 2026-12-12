@echo off
chcp 65001 >nul
title 發布 LZHCard 電腦版遊戲更新封包
cd /d "%~dp0"
echo ==========================================================
echo   LZHCard 電腦版遊戲更新封包建置與發布工具
echo ==========================================================
echo.
echo 請選擇要建置的頻道：
echo   [1] 測試服 (staging) — 預設推薦，先驗證無誤
echo   [2] 正式服 (prod)    — 僅於測試服驗證完成後使用
echo.
set /p CH_CHOICE=請輸入選項 (1 或 2，預設 1): 
set CHANNEL=staging
if "%CH_CHOICE%"=="2" set CHANNEL=prod

echo.
set /p PUB_CHOICE=是否打包完成後直接透過 GitHub CLI 上傳至 GitHub Releases？(y/N): 
set PUB_FLAG=
if /i "%PUB_CHOICE%"=="y" set PUB_FLAG=-PublishGitHub

echo.
echo 即將執行：頻道=%CHANNEL% %PUB_FLAG%
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-launcher.ps1" -BuildGameZip -Channel %CHANNEL% %PUB_FLAG% -OpenOutput
if errorlevel 1 (
    echo.
    echo [錯誤] 建置或發布失敗，請檢視上方訊息。
    pause
    exit /b 1
)
echo.
echo [完成] 已產出電腦版遊戲更新封包並同步更新 launcher-manifest.json！
pause
