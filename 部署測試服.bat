@echo off
chcp 65001 >nul
title LZHCard 部署至【測試服 Staging】（不影響正式玩家資料）
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\lzhcard\scripts\deploy-env.ps1" -Env staging
pause
