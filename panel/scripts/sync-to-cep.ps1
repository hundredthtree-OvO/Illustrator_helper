$ErrorActionPreference = "Stop"

$panelDir = Split-Path -Parent $PSScriptRoot
$sourceDir = Join-Path $panelDir "dist-cep"
$cepClientDir = Join-Path (Split-Path -Parent $panelDir) "cep\ui"

if (-not (Test-Path -LiteralPath $sourceDir)) {
  throw "Build output not found: $sourceDir"
}

New-Item -ItemType Directory -Path $cepClientDir -Force | Out-Null

Push-Location $sourceDir
try {
  $null = & cmd.exe /c "xcopy /E /I /Y * `"$cepClientDir\`""
  $xcopyExitCode = $LASTEXITCODE
  if ($xcopyExitCode -gt 1) {
    throw "xcopy failed with exit code $xcopyExitCode"
  }
} finally {
  Pop-Location
}

Write-Output "Synced panel build to $cepClientDir"
