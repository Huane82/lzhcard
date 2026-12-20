@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-launcher.ps1" -InteractiveGameRelease %*
if errorlevel 1 (
    echo.
    echo [ERROR] Release build failed. See messages above.
    pause
    exit /b 1
)
echo.
pause
