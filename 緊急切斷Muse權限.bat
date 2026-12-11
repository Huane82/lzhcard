@echo off
chcp 65001 > nul
title LZHCard - 緊急切斷 Meta Muse 權限
color 0C

echo ==================================================================
echo   [緊急安全開關] 正在立即切斷 Meta Muse 對 Antigravity 的所有權限...
echo ==================================================================
echo.

cd /d "D:\lzhcard"
node "D:\lzhcard\scripts\muse-kill-switch.mjs" --kill

echo.
pause
