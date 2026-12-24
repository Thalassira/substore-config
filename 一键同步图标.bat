@echo off
setlocal
chcp 936 >nul
cd /d "%~dp0" || exit /b 1
title Mihomo 双版本与图标同步工具

echo =======================================================
echo          Mihomo 双版本与图标同步工具 (Base64 离线内联)
echo =======================================================
echo.

where py >nul 2>nul
if %ERRORLEVEL% equ 0 (
    py sync-icons.py
    goto check
)

where python >nul 2>nul
if %ERRORLEVEL% equ 0 (
    python sync-icons.py
    goto check
)

where node >nul 2>nul
if %ERRORLEVEL% equ 0 (
    node sync-icons.js
    goto check
)

if exist "%LOCALAPPDATA%\Programs\Python\Python314\python.exe" (
    "%LOCALAPPDATA%\Programs\Python\Python314\python.exe" sync-icons.py
    goto check
)

if exist "D:\Software\01_Tools\NodeJS\node.exe" (
    "D:\Software\01_Tools\NodeJS\node.exe" sync-icons.js
    goto check
)

echo [错误] 未能在系统中找到 Python 或 Node.js 环境！
pause
exit /b 1

:check
set "result=%ERRORLEVEL%"
if "%result%"=="0" (
    echo [成功] 已同步标准版和 DNS 保留版，请运行一键检查配置.bat。
) else (
    echo [失败] 同步未完成，请检查上面的错误信息。
)
pause
exit /b %result%
