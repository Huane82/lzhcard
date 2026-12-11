@echo off
chcp 65001 >nul
title LZHCard 部署至【正式服 Production】
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\lzhcard\scripts\deploy-env.ps1" -Env prod
pause
