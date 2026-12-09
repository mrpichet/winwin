param(
    [string]$Container = "car-system-postgres-1",
    [string]$Database = "car_system",
    [string]$User = "car"
)

$ErrorActionPreference = "Stop"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$dataDirectory = Join-Path $PSScriptRoot "..\backend\data"
New-Item -ItemType Directory -Force -Path $dataDirectory | Out-Null
$destination = Join-Path $dataDirectory "postgres-snapshot-$stamp.json"

if (Test-Path -LiteralPath $destination) {
    throw "Refusing to overwrite existing export: $destination"
}

$payload = & docker exec $Container psql -U $User -d $Database -At -c "SELECT payload::text FROM car_snapshot WHERE id = 1;"
if ($LASTEXITCODE -ne 0) {
    throw "Could not export car_snapshot from PostgreSQL container '$Container'."
}
if ([string]::IsNullOrWhiteSpace(($payload -join ""))) {
    throw "No snapshot row found in $Database.car_snapshot. No file was written."
}

[System.IO.File]::WriteAllText($destination, ($payload -join "") + [Environment]::NewLine, [System.Text.UTF8Encoding]::new($false))
Write-Output "Snapshot exported without modifying PostgreSQL: $destination"
Write-Output "To import it into an empty SQL Server database, set CAR_DATA_FILE=/app/data/$([System.IO.Path]::GetFileName($destination)) in .env, then start the app. Keep the export as a backup."
