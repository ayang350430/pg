@echo off
setlocal
set ROOT=%~dp0..
set JAVA_HOME=%ROOT%\.tools\jdk-21
set ANDROID_HOME=%ROOT%\.tools\android-sdk
set ANDROID_SDK_ROOT=%ANDROID_HOME%
set PATH=%JAVA_HOME%\bin;%ANDROID_HOME%\cmdline-tools\latest\bin;%ANDROID_HOME%\platform-tools;%PATH%

cd /d "%ROOT%"
call npm run cap:sync
if errorlevel 1 exit /b 1

powershell -ExecutionPolicy Bypass -File "%ROOT%\scripts\setup-android-icons.ps1"

cd /d "%ROOT%\android"
call gradlew.bat assembleDebug --no-daemon
if errorlevel 1 exit /b 1

if not exist "%ROOT%\public\downloads" mkdir "%ROOT%\public\downloads"
copy /Y "%ROOT%\android\app\build\outputs\apk\debug\app-debug.apk" "%ROOT%\public\downloads\pg-baxi.apk"
echo APK_READY %ROOT%\public\downloads\pg-baxi.apk
exit /b 0
