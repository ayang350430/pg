@echo off
chcp 65001 >nul
title PG Baxi 启动

set "NODE=C:\Program Files\nodejs"
set "PATH=%NODE%;%PATH%"

cd /d "%~dp0"

echo ========================================
echo   PG Baxi 免费源码 - 一键启动
echo ========================================
echo.

if not exist "backend\node_modules\" (
  echo [1/3] 安装后端依赖...
  cd backend
  call npm.cmd install
  cd ..
)

if not exist "backend\.db-inited" (
  echo [2/3] 初始化 MySQL 数据库...
  cd backend
  call npm.cmd run init
  cd ..
)

if not exist "node_modules\" (
  echo [3/3] 安装前端依赖...
  call npm.cmd install
)

echo.
echo 检查 MySQL...
powershell -NoProfile -Command "$c=Test-NetConnection 127.0.0.1 -Port 3306 -WarningAction SilentlyContinue; if(-not $c.TcpTestSucceeded){ $m='C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqld.exe'; $i='C:\ProgramData\MySQL\MySQL Server 8.4\my.ini'; if(Test-Path $m){ Start-Process $m -ArgumentList ('--defaults-file=\"'+$i+'\"') -WindowStyle Hidden; Start-Sleep 2; Write-Host 'MySQL 已启动' } else { Write-Host '请先运行 backend\scripts\start-mysql.bat 安装/启动 MySQL' } } else { Write-Host 'MySQL 已在运行' }"

echo.
echo 检查并释放 8080 端口...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"

echo 启动后端 API  http://localhost:8080
start "PG-Baxi-API" cmd /k "cd /d %~dp0backend && npm.cmd start"

timeout /t 2 /nobreak >nul

echo 启动前端      http://localhost:5180
start "PG-Baxi-Web" cmd /k "cd /d %~dp0 && npm.cmd run dev"

echo.
echo 演示账号: demo / 123456
echo 后台登录: http://localhost:5180/admin/login  (admin/admin123)
echo 浏览器打开 http://localhost:5180
echo.
pause
