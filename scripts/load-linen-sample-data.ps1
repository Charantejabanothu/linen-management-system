param(
  [string]$Database = $(if ($env:DB_NAME) { $env:DB_NAME } else { "linen" }),
  [string]$DbUser = $(if ($env:DB_USER) { $env:DB_USER } else { "root" }),
  [string]$DbHost = $(if ($env:DB_HOST) { $env:DB_HOST } else { "localhost" }),
  [int]$DbPort = $(if ($env:DB_PORT) { [int]$env:DB_PORT } else { 3306 }),
  [string]$DbPassword = $env:DB_PASSWORD
)

$sqlFile = Join-Path $PSScriptRoot "linen-store-sample-data.sql"

if (-not (Test-Path -LiteralPath $sqlFile)) {
  throw "Sample SQL file not found: $sqlFile"
}

$mysql = Get-Command mysql -ErrorAction SilentlyContinue
if (-not $mysql) {
  throw "mysql command was not found. Install MySQL client or add mysql.exe to PATH."
}

$arguments = @(
  "--host=$DbHost",
  "--port=$DbPort",
  "--user=$DbUser",
  $Database
)

if ($DbPassword) {
  $arguments = @("--password=$DbPassword") + $arguments
}

Write-Host "Loading sample linen store data into database '$Database'..."
Get-Content -LiteralPath $sqlFile -Raw | & $mysql.Source @arguments

if ($LASTEXITCODE -ne 0) {
  throw "Sample data load failed with exit code $LASTEXITCODE."
}

Write-Host "Sample data loaded."
