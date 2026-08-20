$account = 'qsnjt001'
$apiKey = 'N4S6vu2m1oSCFmqzVvVX2oF6PZbrBwja'
$user = 'demo_test_' + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$md5 = [Security.Cryptography.MD5]::Create()
$raw = $account + ':' + $user + ':' + $apiKey
$pwd = ([BitConverter]::ToString($md5.ComputeHash([Text.Encoding]::UTF8.GetBytes($raw)))).Replace('-', '').Substring(0, 16).ToLower()

Write-Host "user=$user pwd=$pwd"

$reg = @{
  account  = $account
  api_key  = $apiKey
  username = $user
  password = $pwd
  api_code = 'PG'
  currency = 'BRL'
}
$r1 = Invoke-WebRequest -Uri 'https://ap.xh-api.com/ley/register' -Method POST -Body $reg -UseBasicParsing -TimeoutSec 20
Write-Host 'register:' $r1.Content

$login = @{
  account  = $account
  api_key  = $apiKey
  username = $user
  password = $pwd
  api_code = 'PG'
  gameType = '3'
  gameCode = '126'
  currency = 'BRL'
  lang     = 'pt'
}
$r2 = Invoke-WebRequest -Uri 'https://ap.xh-api.com/ley/login' -Method POST -Body $login -UseBasicParsing -TimeoutSec 20
Write-Host 'login:' $r2.Content.Substring(0, [Math]::Min(400, $r2.Content.Length))
