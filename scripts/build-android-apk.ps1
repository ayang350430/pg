$ErrorActionPreference = 'Stop'
$Root = Split-Path $PSScriptRoot -Parent
$Tools = Join-Path $Root '.tools'
$Jdk = Join-Path $Tools 'jdk-21'
$Sdk = Join-Path $Tools 'android-sdk'
$Cmdline = Join-Path $Sdk 'cmdline-tools\latest'
$Zip = Join-Path $Tools 'cmdline-tools.zip'

New-Item -ItemType Directory -Force -Path $Tools | Out-Null
$env:JAVA_HOME = $Jdk
$env:ANDROID_HOME = $Sdk
$env:ANDROID_SDK_ROOT = $Sdk
$env:Path = "$Jdk\bin;$Cmdline\bin;$Sdk\platform-tools;$env:Path"

if (-not (Test-Path "$Cmdline\bin\sdkmanager.bat")) {
  Write-Host 'Downloading Android commandline tools...'
  curl.exe -L 'https://dl.google.com/android/repository/commandlinetools-win-13114758_latest.zip' -o $Zip
  $stage = Join-Path $Tools 'cmdline-stage'
  if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
  Expand-Archive -Path $Zip -DestinationPath $stage -Force
  New-Item -ItemType Directory -Force -Path (Join-Path $Sdk 'cmdline-tools') | Out-Null
  if (Test-Path (Join-Path $Sdk 'cmdline-tools\latest')) {
    Remove-Item (Join-Path $Sdk 'cmdline-tools\latest') -Recurse -Force
  }
  Move-Item (Join-Path $stage 'cmdline-tools') (Join-Path $Sdk 'cmdline-tools\latest')
  Remove-Item $stage -Recurse -Force
  Remove-Item $Zip -Force -ErrorAction SilentlyContinue
}

Write-Host 'Installing Android SDK packages...'
$yes = ('y' * 20) -join "`n"
$yes | & "$Cmdline\bin\sdkmanager.bat" --sdk_root=$Sdk `
  'platform-tools' `
  'platforms;android-36' `
  'build-tools;36.0.0' | Out-Host

Write-Host 'Syncing Capacitor project...'
Push-Location $Root
npm run cap:sync
if ($LASTEXITCODE -ne 0) { throw 'cap sync failed' }

Write-Host 'Applying launcher icons...'
powershell -ExecutionPolicy Bypass -File (Join-Path $Root 'scripts\setup-android-icons.ps1')

Write-Host 'Building debug APK...'
Push-Location (Join-Path $Root 'android')
.\gradlew.bat assembleDebug --no-daemon
if ($LASTEXITCODE -ne 0) { throw 'gradle build failed' }
Pop-Location

$apk = Join-Path $Root 'android\app\build\outputs\apk\debug\app-debug.apk'
$outDir = Join-Path $Root 'public\downloads'
$outApk = Join-Path $outDir 'pg-baxi.apk'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
Copy-Item $apk $outApk -Force
Write-Host "APK ready: $outApk"
Write-Host "Size: $((Get-Item $outApk).Length) bytes"
Pop-Location
