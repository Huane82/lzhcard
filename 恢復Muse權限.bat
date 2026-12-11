@echo off
chcp 65001 > nul
title LZHCard - 恢復並重新簽發 Meta Muse 權限
color 0A

echo ==================================================================
echo   正在恢復 Meta Muse 權限並重新簽發全新 Bearer Token...
echo ==================================================================
echo.

cd /d "D:\lzhcard"
node "D:\lzhcard\scripts\muse-kill-switch.mjs" --restore

echo.
pause
