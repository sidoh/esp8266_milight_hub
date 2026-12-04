# Remote Output Routing — Hub UI & Cron / CLI Automation Guide

Switch any physical Mi-Light / MiBoxer remote or wall panel (e.g. **B8 0x4542**) between **Live Lights Only** (hardware 2.4 GHz RF relay via zone_bridges, Virtual/MQTT muted), **Virtual / Demo Only** (MQTT to 3D Virtual House / HA / Homebridge), or **Both**.

## 1. One-Click Switching in the Hub UI (/#/remotes)
Select the remote on the left, pick **RF Target** (e.g. Main 8-Zone Remote 0x125C), and click **Live Lights Only**, **Virtual / Demo Only**, or **Both (Live + Virtual)**.

## 2. Linux / Orange Pi / macOS CLI & crontab
```sh
chmod +x scripts/hub-remote-route.sh
./scripts/hub-remote-route.sh 192.168.7.121 0x4542 live 0x125C
./scripts/hub-remote-route.sh 192.168.7.121 0x4542 virtual
./scripts/hub-remote-route.sh 192.168.7.121 0x4542 both 0x125C
./scripts/hub-remote-route.sh 192.168.7.121 0x4542 status

# Crontab example (auto-return B8 to Live House Lights at 18:00 every evening):
0 18 * * * /opt/esp8266_milight_hub/scripts/hub-remote-route.sh 192.168.7.121 0x4542 live 0x125C >/dev/null 2>&1
```

## 3. Windows PowerShell
```powershell
.\scripts\hub-remote-route.ps1 -HubIp 192.168.7.121 -SourceHex 0x4542 -Mode live -TargetHex 0x125C
.\scripts\hub-remote-route.ps1 -HubIp 192.168.7.121 -SourceHex 0x4542 -Mode virtual
.\scripts\hub-remote-route.ps1 -HubIp 192.168.7.121 -SourceHex 0x4542 -Mode status
```
