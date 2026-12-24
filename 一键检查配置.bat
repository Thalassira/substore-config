@echo off
setlocal
chcp 936 >nul
cd /d "%~dp0" || exit /b 1
title Mihomo 双版本配置检查
where node >nul 2>nul
if errorlevel 1 (
    color 0C
    echo [失败] 找不到 Node.js，请确认 node 命令可用。
    set "result=1"
    goto finish
)
if not exist "check-report.cjs" (
    color 0C
    echo [失败] 缺少中文报告文件 check-report.cjs，请恢复后重试。
    set "result=1"
    goto finish
)
if not exist "test-preserve-dns.cjs" (
    color 0C
    echo [失败] 缺少配置检查文件 test-preserve-dns.cjs，请恢复后重试。
    set "result=1"
    goto finish
)
node --test --test-reporter=./check-report.cjs test-preserve-dns.cjs
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo 查看详细错误可运行：node --test test-preserve-dns.cjs
:finish
echo 按任意键退出...
pause >nul
exit /b %result%
