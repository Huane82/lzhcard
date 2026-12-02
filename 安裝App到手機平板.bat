@echo off
chcp 65001 >nul
title LZHCard 一鍵安裝到手機與平板 (Android / iPhone / iPad)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\lzhcard\scripts\install-to-device.ps1"
