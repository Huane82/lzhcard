@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================================
echo   LZHCard Git 歷史紀錄清除工具（同步清除 main 與 staging 分支）
echo   警告：此操作將永久覆寫遠端 origin/main 與 origin/staging 紀錄！
echo ============================================================
echo.
set /p CONFIRM=確定要清除 main 與 staging 的全部歷史紀錄嗎？(輸入 YES 繼續): 
if /I not "%CONFIRM%"=="YES" (
    echo 已取消操作，未做任何變更。
    pause
    exit /b 0
)

for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set ORIG_BRANCH=%%b

echo.
echo [1/2] 正在重設 main 分支歷史紀錄...
git checkout main || goto :err
git checkout --orphan temp_clean_main || goto :err
git add -A || goto :err
git commit -m "Clean start (main)" || goto :err
git branch -f main HEAD || goto :err
git checkout main || goto :err
git branch -D temp_clean_main
git push -f origin main || goto :err

git show-ref --verify --quiet refs/heads/staging
if %errorlevel%==0 (
    echo.
    echo [2/2] 正在重設 staging 測試服分支歷史紀錄...
    git checkout staging || goto :err
    git checkout --orphan temp_clean_staging || goto :err
    git add -A || goto :err
    git commit -m "Clean start (staging)" || goto :err
    git branch -f staging HEAD || goto :err
    git checkout staging || goto :err
    git branch -D temp_clean_staging
    git push -f origin staging || goto :err
) else (
    echo.
    echo [2/2] 本機尚未建立 staging 分支，將由最新 main 建立並強制推送至 origin/staging...
    git branch -f staging main || goto :err
    git push -f origin staging || goto :err
)

git checkout "%ORIG_BRANCH%" >nul 2>&1
echo.
echo 完成！main 與 staging 兩條分支歷史已同步清空並強制推送完成。
pause
exit /b 0

:err
echo.
echo [錯誤] 清除過程發生異常，請檢查工作區或網路連線狀態！
pause
exit /b 1
