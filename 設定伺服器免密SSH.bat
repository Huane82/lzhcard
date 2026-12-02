@echo off
chcp 65001 >nul
title LZHCard 伺服器免密 SSH 金鑰設定（設定一次以後全自動免打密碼）
echo ==========================================================
echo   設定免密 SSH 連線至自架伺服器 (lzhadmin@192.168.0.84)
echo   請輸入最後一次伺服器密碼，完成後部署不再詢問密碼！
echo ==========================================================
echo.
if not exist "%USERPROFILE%\.ssh\id_ed25519.pub" (
    echo [*] 本機尚未建立 SSH 金鑰，正在產生無密碼金鑰...
    ssh-keygen -t ed25519 -N "" -f "%USERPROFILE%\.ssh\id_ed25519"
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$pub = Get-Content '$env:USERPROFILE\.ssh\id_ed25519.pub' -Raw; ssh lzhadmin@192.168.0.84 \"mkdir -p ~/.ssh && chmod 700 ~/.ssh && echo '$($pub.Trim())' >> ~/.ssh/authorized_keys && sort -u ~/.ssh/authorized_keys -o ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys && echo '[OK] SSH 免密金鑰設定完成！'\""
echo.
pause
