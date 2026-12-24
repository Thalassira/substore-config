@echo off
setlocal
chcp 936 >nul
cd /d "%~dp0" || exit /b 1
where node >nul 2>nul
if errorlevel 1 (
    echo [错误] 配置检查需要 Node.js，请确认 node 命令可用。
    pause
    exit /b 1
)
node --test test-preserve-dns.cjs
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo [错误] 请先修正上面的检查失败项，再发布脚本。
pause
exit /b %result%
