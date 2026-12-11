@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-remote-bridge.ps1" %*
echo.
pause
