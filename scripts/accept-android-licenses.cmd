@echo off
setlocal
set ROOT=%~dp0..
set JAVA_HOME=%ROOT%\.tools\jdk-21
set ANDROID_HOME=%ROOT%\.tools\android-sdk
set ANDROID_SDK_ROOT=%ANDROID_HOME%
set PATH=%JAVA_HOME%\bin;%ANDROID_HOME%\cmdline-tools\latest\bin;%ANDROID_HOME%\platform-tools;%PATH%

powershell -ExecutionPolicy Bypass -File "%ROOT%\scripts\accept-android-licenses.ps1"

echo Installing SDK packages...
for /l %%i in (1,1,200) do @echo y> "%TEMP%\sdk_yes.txt"
(
  for /l %%i in (1,1,200) do @type "%TEMP%\sdk_yes.txt"
) | "%ANDROID_HOME%\cmdline-tools\latest\bin\sdkmanager.bat" --sdk_root="%ANDROID_HOME%" --licenses

"%ANDROID_HOME%\cmdline-tools\latest\bin\sdkmanager.bat" --sdk_root="%ANDROID_HOME%" "platform-tools" "platforms;android-36" "build-tools;35.0.0"
if errorlevel 1 exit /b 1

echo SDK install done.
exit /b 0
