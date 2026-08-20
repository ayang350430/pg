$account = 'qsnjt001'
$apiKey = 'N4S6vu2m1oSCFmqzVvVX2oF6PZbrBwja'
$body = @{ account = $account; api_key = $apiKey; currency = 'BRL'; pageSize = 20 }
$r = Invoke-WebRequest -Uri 'https://ap.xh-api.com/ley/api_code/list' -Method POST -Body $body -UseBasicParsing -TimeoutSec 30
Write-Host $r.Content
