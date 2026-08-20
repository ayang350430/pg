$Root = Split-Path $PSScriptRoot -Parent
$Sdk = Join-Path $Root '.tools\android-sdk'
$Lic = Join-Path $Sdk 'licenses'
New-Item -ItemType Directory -Force -Path $Lic | Out-Null

@'
24333f8a63b6825ea9c5514f83c2829b004d1fee
d56f5187479451eabf01fb78af6dfcb131a6481e
84831b9409646a918e30573bab4c9c91346d8abd
'@ | Set-Content -Path (Join-Path $Lic 'android-sdk-license') -Encoding ascii

'84831b9409646a918e30573bab4c9c91346d8abd' | Set-Content -Path (Join-Path $Lic 'android-sdk-preview-license') -Encoding ascii
'601085b94cd77f0b54ff86406957099ebe79c4c6' | Set-Content -Path (Join-Path $Lic 'android-googletv-license') -Encoding ascii
'33b6a2b64607f11b759f220ecee247afd4b2ec49' | Set-Content -Path (Join-Path $Lic 'android-sdk-arm-dbt-license') -Encoding ascii
'd975f751698a77b662f1254ddbeac4901e3e269f' | Set-Content -Path (Join-Path $Lic 'google-gdk-license') -Encoding ascii
'1de00fd493f7a86d5d93914b5e7ebf0ce07b03d9' | Set-Content -Path (Join-Path $Lic 'mips-android-sysimage-license') -Encoding ascii

Write-Host "License files written to $Lic"
