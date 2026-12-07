@echo off
chcp 936 >nul
title 紫微斗数排盘引擎
cd /d "E:\ziwei-doushu-deploy"
echo.
echo   ================================================
echo    紫微斗数开源排盘引擎 - 本地服务
echo   ================================================
echo.
echo   正在启动，首次编译约需 10-30 秒...
echo   启动后请在浏览器打开: http://localhost:3000
echo.
echo   关闭本窗口即停止服务。
echo.
start "" /b cmd /c "timeout /t 12 >nul & start "" http://localhost:3000"
call npm run dev
echo.
echo   服务已停止。
pause
