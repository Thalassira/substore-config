@echo off
setlocal
chcp 936 >nul
cd /d "%~dp0" || exit /b 1
title Mihomo 双版本与图标同步工具

where py >nul 2>nul
if %ERRORLEVEL% equ 0 (
    py sync-icons.py --report
    goto check
)

where python >nul 2>nul
if %ERRORLEVEL% equ 0 (
    python sync-icons.py --report
    goto check
)

where node >nul 2>nul
if %ERRORLEVEL% equ 0 (
    node sync-icons.js --report
    goto check
)

if exist "%LOCALAPPDATA%\Programs\Python\Python314\python.exe" (
    "%LOCALAPPDATA%\Programs\Python\Python314\python.exe" sync-icons.py --report
    goto check
)

if exist "D:\Software\01_Tools\NodeJS\node.exe" (
    "D:\Software\01_Tools\NodeJS\node.exe" sync-icons.js --report
    goto check
)

color 0C
echo [失败] 未找到 Python 或 Node.js，无法同步图标。
set "result=1"
goto finish

:check
set "result=%ERRORLEVEL%"
:finish
echo 按任意键退出...
pause >nul
exit /b %result%
