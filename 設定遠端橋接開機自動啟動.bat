@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-bridge-startup.ps1" %*
echo.
pause
