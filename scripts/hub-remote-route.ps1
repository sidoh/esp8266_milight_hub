param([string]$HubIp = "192.168.7.121", [string]$SourceHex = "0x4542", [ValidateSet("live","virtual","both","status")][string]$Mode = "status", [string]$TargetHex = "0x125C")
$ErrorActionPreference = "Stop"
$base = if ($HubIp -match "^https?://") { $HubIp } else { "http://$HubIp" }
$srcId = [Convert]::ToInt32($SourceHex.Replace("0x",""), 16)
$tgtId = [Convert]::ToInt32($TargetHex.Replace("0x",""), 16)
$remotes = curl.exe --noproxy "*" -sS "$base/api/remotes" | ConvertFrom-Json
$settings = curl.exe --noproxy "*" -sS "$base/settings" | ConvertFrom-Json
$srcRem = $remotes | Where-Object { [int]$_.device_id -eq $srcId } | Select-Object -First 1
if (-not $srcRem) { throw "Remote $SourceHex not found" }
$curB = @($settings.zone_bridges | Where-Object { [int]$_.source_device_id -eq $srcId })
if ($Mode -eq "status") { $on = ($srcRem.active -ne $false); $m = if ($curB.Count -gt 0 -and -not $on) { "live" } elseif ($curB.Count -gt 0) { "both" } else { "virtual" }; [PSCustomObject]@{ Hex=$srcRem.hex_id; Name=$srcRem.name; Mode=$m; TargetId=$curB[0].target_device_id; MqttActive=$on }; return }
$nb = @($settings.zone_bridges | Where-Object { [int]$_.source_device_id -ne $srcId })
if ($Mode -in @("live","both")) {
  $tr = $remotes | Where-Object { [int]$_.device_id -eq $tgtId } | Select-Object -First 1
  $tt = if ($tr) { $tr.remote_type } else { $srcRem.remote_type }
  $mz = if ($srcRem.num_zones) { [int]$srcRem.num_zones } else { 8 }
  $tmz = if ($tr -and $tr.num_zones) { [int]$tr.num_zones } else { $mz }
  foreach ($z in 0..$mz) { $nb += [PSCustomObject]@{ source_device_id=$srcId; source_type=$srcRem.remote_type; source_group=$z; target_device_id=$tgtId; target_type=$tt; target_group=$(if ($z -eq 0){0}else{[Math]::Min($z,$tmz)}); white_mode="pure_white_v2" } }
}
$settings.zone_bridges = $nb
if ($Mode -eq "live" -and $settings.device_ids) { $settings.device_ids = @($settings.device_ids | Where-Object { [int]$_ -ne $srcId }) }
$srcRem.active = ($Mode -ne "live")
curl.exe --noproxy "*" -sS -X PUT -H "Content-Type: application/json" -d ($settings | ConvertTo-Json -Depth 12 -Compress) "$base/settings" | Out-Null
curl.exe --noproxy "*" -sS -X POST -H "Content-Type: application/json" -d ($srcRem | ConvertTo-Json -Depth 12 -Compress) "$base/api/remotes" | Out-Null
Write-Host "Switched $($srcRem.hex_id) ($($srcRem.name)) -> Mode: $Mode" -ForegroundColor Green

