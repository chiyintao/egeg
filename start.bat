@echo off
setlocal EnableExtensions
chcp 65001 >nul
title 研词破晓 · KaoYanLex — 考研英语一学习工作台
cd /d "%~dp0"

echo.
echo ============================================================
echo   研词破晓 · KaoYanLex — 考研英语一终极学习应用
echo   FSRS-6 记忆调度 · 5,615 真实大纲词 · 本地离线优先
echo ============================================================
echo.

where pnpm >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 pnpm 命令。
    echo        请先安装 Node.js ^(建议 v20+^)，然后执行：
    echo        npm install -g pnpm   或   corepack enable
    echo.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [1/3] 首次启动，正在安装项目依赖 ^(pnpm install^)...
    call pnpm install
    if errorlevel 1 (
        echo.
        echo [错误] 依赖安装失败，请检查网络连接或 pnpm 镜像源配置。
        pause
        exit /b 1
    )
    echo.
) else (
    echo [1/3] 依赖目录 node_modules 已就绪。
)

if not exist "dist\index.html" (
    echo [2/3] 未检测到构建产物 dist\，正在执行生产构建 ^(pnpm build^)...
    call pnpm build
    if errorlevel 1 (
        echo.
        echo [错误] 生产构建失败，请查看上方报错信息。
        pause
        exit /b 1
    )
    echo.
) else (
    echo [2/3] 生产构建产物 dist\ 已就绪。
)

echo [3/3] 正在启动本地学习工作台服务：http://127.0.0.1:4173
echo       浏览器将在 2 秒后自动打开；按 Ctrl+C 可随时停止服务。
echo       ^(你的所有学习进度、笔记与复习记录均安全保存在本地浏览器 IndexedDB 中^)
echo.

start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://127.0.0.1:4173'"
call pnpm preview --port 4173 --host 127.0.0.1

if errorlevel 1 (
    echo.
    echo [提示] 预览服务已退出。若 4173 端口被占用，可手动执行：
    echo        pnpm preview --port 4174 --host 127.0.0.1
    pause
    exit /b 1
)

endlocal
