@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-and-upload-drive.ps1" %*
echo.
pause
