$account = 'qsnjt001'
$apiKey = 'N4S6vu2m1oSCFmqzVvVX2oF6PZbrBwja'
$body = @{ account = $account; api_key = $apiKey; api_code = 'PG'; currency = 'BRL'; status = 1; page = 1; pageSize = 3 }
$r = Invoke-WebRequest -Uri 'https://ap.xh-api.com/ley/gamelist' -Method POST -Body $body -UseBasicParsing -TimeoutSec 30
Write-Host $r.Content
