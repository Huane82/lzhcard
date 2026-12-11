@echo off
chcp 65001 >nul
cd /d "%~dp0desktop-widget"
echo ============================================================
echo   LZHCard 獨立測試啟動器軟體 (Test Studio)
echo   啟動後可直接於電腦測試，並自動支援手機管理員面板即時遠端操作
echo ============================================================
if exist "node_modules\electron\dist\electron.exe" (
    start "" "node_modules\electron\dist\electron.exe" "test-studio-main.js" %*
) else (
    npx electron test-studio-main.js %*
)
