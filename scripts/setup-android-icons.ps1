# 将 resources/icon.png 复制为 Android 启动图标（各密度暂用同一图，发布前建议用 Android Studio 生成正式图标）
$icon = Join-Path $PSScriptRoot "..\resources\icon.png"
$res = Join-Path $PSScriptRoot "..\android\app\src\main\res"
foreach ($dir in @("mipmap-hdpi","mipmap-mdpi","mipmap-xhdpi","mipmap-xxhdpi","mipmap-xxxhdpi")) {
  $target = Join-Path $res $dir
  if (Test-Path $target) {
    Copy-Item $icon (Join-Path $target "ic_launcher.png") -Force
    Copy-Item $icon (Join-Path $target "ic_launcher_round.png") -Force
    Copy-Item $icon (Join-Path $target "ic_launcher_foreground.png") -Force
  }
}
Write-Host "Android launcher icons updated from resources/icon.png"
