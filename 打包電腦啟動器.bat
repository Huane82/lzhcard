@echo off
chcp 65001 >nul
title 打包 LZHCard 電腦啟動器 (Windows 安裝檔)
cd /d "%~dp0"
echo ==========================================================
echo   LZHCard 電腦啟動器打包工具 (NSIS .exe)
echo ==========================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-launcher.ps1" -BuildLauncher -OpenOutput
if errorlevel 1 (
    echo.
    echo [錯誤] 打包失敗，請檢視上方訊息。
    pause
    exit /b 1
)
echo.
echo [完成] 已產出安裝檔並開啟輸出資料夾！
pause
