@echo off
setlocal
chcp 65001 >nul

cd /d "%~dp0"

echo [1/3] 检查 Node.js 和 npm...
where node >nul 2>nul
if errorlevel 1 (
  echo 未检测到 Node.js，请先安装 Node.js。
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo 未检测到 npm，请先正确安装 Node.js。
  pause
  exit /b 1
)

echo [2/3] 检查依赖...
if not exist "node_modules" (
  echo 未找到 node_modules，正在安装依赖...
  call npm install
  if errorlevel 1 (
    echo npm install 执行失败。
    pause
    exit /b 1
  )
)

echo [3/3] 启动开发服务器...
echo 关闭此窗口将停止服务。
echo.
call npm run dev

if errorlevel 1 (
  echo 开发服务器启动失败。
  pause
  exit /b 1
)

endlocal
