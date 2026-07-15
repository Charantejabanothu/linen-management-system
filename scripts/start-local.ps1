[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$npmCommand = 'C:\Program Files\nodejs\npm.cmd'
$runtimeDirectory = Join-Path $projectRoot 'runtime-logs'

if (-not (Test-Path -LiteralPath $npmCommand)) {
  throw "npm was not found at $npmCommand. Install Node.js, then run this script again."
}

New-Item -ItemType Directory -Path $runtimeDirectory -Force | Out-Null

function Test-PortListening {
  param([int]$Port)

  return Test-NetConnection -ComputerName localhost -Port $Port -InformationLevel Quiet
}

function Start-LinenService {
  param(
    [string]$Name,
    [int]$Port,
    [string]$WorkingDirectory,
    [string[]]$Arguments
  )

  if (Test-PortListening -Port $Port) {
    Write-Host "$Name is already available on port $Port."
    return
  }

  $stdout = Join-Path $runtimeDirectory "$Name-stdout.log"
  $stderr = Join-Path $runtimeDirectory "$Name-stderr.log"

  Start-Process `
    -FilePath $npmCommand `
    -ArgumentList $Arguments `
    -WorkingDirectory $WorkingDirectory `
    -WindowStyle Hidden `
    -RedirectStandardOutput $stdout `
    -RedirectStandardError $stderr

  for ($attempt = 1; $attempt -le 12; $attempt++) {
    Start-Sleep -Seconds 1
    if (Test-PortListening -Port $Port) {
      Write-Host "$Name started on port $Port."
      return
    }
  }

  throw "$Name did not start on port $Port. See $stderr for details."
}

Start-LinenService -Name 'api' -Port 5000 `
  -WorkingDirectory $projectRoot `
  -Arguments @('run', 'api:fastapi')

Start-LinenService -Name 'login' -Port 5173 `
  -WorkingDirectory (Join-Path $projectRoot 'login-linen\login-linen') `
  -Arguments @('run', 'dev', '--', '--host', 'localhost', '--port', '5173')

Start-LinenService -Name 'user' -Port 5174 `
  -WorkingDirectory (Join-Path $projectRoot 'user-linen\user-linen') `
  -Arguments @('run', 'dev', '--', '--host', 'localhost', '--port', '5174')

Start-LinenService -Name 'admin' -Port 5175 `
  -WorkingDirectory (Join-Path $projectRoot 'admin-linen') `
  -Arguments @('run', 'dev')

Write-Host 'Linen Management System is ready.'
