@echo off
setlocal
chcp 65001 >nul

cd /d "%~dp0"

echo [1/4] 检查 Node.js 和 npm...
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

echo [2/4] 检查依赖...
if not exist "node_modules" (
  echo 未找到 node_modules，正在安装依赖...
  call npm install
  if errorlevel 1 (
    echo npm install 执行失败。
    pause
    exit /b 1
  )
)

echo [3/4] 启动开发服务器...
start "" cmd /c "npm run dev"

echo [4/4] 正在等待服务启动...
timeout /t 3 /nobreak >nul
start http://localhost:5173

echo 已尝试打开浏览器。
echo 如果 5173 被占用，请查看 dev server 窗口中的实际端口。
pause

endlocal
