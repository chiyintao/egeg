@echo off
chcp 65001 >nul
setlocal
title 研词破晓 · KaoYanLex 手机/平板局域网服务

cd /d "%~dp0"

echo.
echo ====================================================
echo   研词破晓 · KaoYanLex — 手机 / 平板局域网直连启动
echo ====================================================
echo.

where pnpm >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 pnpm，请先安装 Node.js 与 pnpm。
    pause
    exit /b 1
)

if not exist "node_modules\" (
    echo [1/3] 首次运行，正在安装依赖...
    call pnpm install
    if errorlevel 1 (
        echo [错误] 依赖安装失败。
        pause
        exit /b 1
    )
)

if not exist "dist\index.html" (
    echo [2/3] 未检测到构建产物，正在执行生产构建...
    call pnpm build
    if errorlevel 1 (
        echo [错误] 构建失败，请查看上方报错信息。
        pause
        exit /b 1
    )
)

call node scripts\print_lan_qr.mjs 4173

echo [3/3] 正在启动局域网服务（含真人播音与三端同步）...
echo       关闭此窗口即可停止服务。
echo.

start "" http://127.0.0.1:4173
call pnpm preview --host 0.0.0.0 --port 4173
pause
