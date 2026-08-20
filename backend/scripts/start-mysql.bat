@echo off
chcp 65001 >nul
title MySQL 初始化与启动

set "MYSQL_BIN=C:\Program Files\MySQL\MySQL Server 8.4\bin"
set "MYSQL_DATA=C:\ProgramData\MySQL\MySQL Server 8.4\Data"
set "MY_INI=C:\ProgramData\MySQL\MySQL Server 8.4\my.ini"
set "SERVICE=MySQL84"

net session >nul 2>&1
if errorlevel 1 (
  echo 需要管理员权限，正在请求提升...
  powershell -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

if not exist "%MYSQL_BIN%\mysqld.exe" (
  echo 未找到 MySQL，请先安装: winget install Oracle.MySQL
  pause
  exit /b 1
)

if not exist "C:\ProgramData\MySQL\MySQL Server 8.4" mkdir "C:\ProgramData\MySQL\MySQL Server 8.4"
if not exist "%MYSQL_DATA%" mkdir "%MYSQL_DATA%"

if not exist "%MY_INI%" (
  copy /Y "%~dp0my.ini" "%MY_INI%" >nul
  echo 已写入配置文件: %MY_INI%
)

if not exist "%MYSQL_DATA%\mysql" (
  echo 正在初始化数据目录...
  "%MYSQL_BIN%\mysqld.exe" --defaults-file="%MY_INI%" --initialize-insecure
  if errorlevel 1 (
    echo 初始化失败
    pause
    exit /b 1
  )
  echo 初始化完成（root 初始无密码）
)

sc query %SERVICE% >nul 2>&1
if errorlevel 1 (
  echo 正在注册 Windows 服务 %SERVICE%...
  "%MYSQL_BIN%\mysqld.exe" --install %SERVICE% --defaults-file="%MY_INI%"
)

echo 正在启动 MySQL 服务...
net start %SERVICE%
if errorlevel 1 (
  echo 启动失败，尝试直接运行 mysqld...
  start "MySQL" "%MYSQL_BIN%\mysqld.exe" --defaults-file="%MY_INI%"
  timeout /t 3 /nobreak >nul
)

echo.
echo MySQL 应在 127.0.0.1:3306 运行
echo 接下来可在 backend 目录执行: npm run init
echo.
pause
