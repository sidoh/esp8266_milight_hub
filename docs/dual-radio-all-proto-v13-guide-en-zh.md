# ESP32 Dual-Radio (all-proto-v13) Build & Verification Guide (EN / 中文)

Reference configuration for consistent firmware builds and joint testing:
- Repository: https://github.com/pauleec/esp8266_milight_hub.git
- Protocol PR branch: pr/remote-protocols-all15 (all-proto-v13 firmware commit 9c362ec, compile_commands.json and tools/miboxer-catalog/ in 1b9d33a, and documentation in 4fc6a6d)
- Separate UI PR branch: pr/web2-ui-bridge (frontend interface, zone visuals, and fixture catalog workflows)
- Reference Hub: 192.168.7.121 (HTTP :80, WebSocket :81), Radio 2 on CSN=15, CE=16

## English Guide

### 1. Prerequisites
- Hardware: ESP32 DevKit (esp32doit-devkit-v1, 4 MB Flash) with primary MiLight radio and secondary nRF24L01+ radio (CSN=15, CE=16).
- Software: Git, PlatformIO CLI (platformio.exe / pio), Node.js, and curl.
- Network: Local network reachability to the target hub (192.168.7.121).

### 2. Clone & Check Out the Protocol Baseline
```bash
git clone https://github.com/pauleec/esp8266_milight_hub.git
cd esp8266_milight_hub
git fetch origin
git checkout pr/remote-protocols-all15
git log -n 3 --oneline
```
Keep pr/web2-ui-bridge in a separate branch or checkout when testing frontend UI features so firmware protocol verification remains isolated.

### 3. Build [env:esp32]
```bash
platformio run -e esp32
```
Compiled firmware binary path: .pio/build/esp32/firmware.bin

### 4. OTA Flash & Consistent Baseline
```bash
HUB_IP="192.168.7.121"
curl -sS -X PUT -H "Content-Type: application/json" -d '{"listen_repeats":0}' "http://${HUB_IP}/settings"
curl -sS -i --http1.1 -H "Expect:" -F "image=@.pio/build/esp32/firmware.bin;filename=firmware.bin;type=application/octet-stream" "http://${HUB_IP}/firmware"
sleep 16
curl -sS -X PUT -H "Content-Type: application/json" -d '{"listen_repeats":3}' "http://${HUB_IP}/settings"
curl -sS "http://${HUB_IP}/about"
```
Confirm patch_rev is "all-proto-v13", dual_rx_active is true, core0_task_active is true, csn_pin is 15, ce_pin is 16, and queue_stats.dropped_packets is 0 before starting test runs.

### 5. Logging & Shared Verification
Run `node tools/log_ios_remotes.mjs 192.168.7.121` during remote tests and record results in `tools/remote-test-checklist-template.md`. Fixture catalog assets reside under `tools/miboxer-catalog/` for reference during zone and UI integration.

## 中文指南（简体中文）

### 1. 环境准备
- 硬件：ESP32 开发板（esp32doit-devkit-v1，4 MB Flash），连接主 MiLight 无线电与第二颗 nRF24L01+ 无线电（CSN=15，CE=16）。
- 软件：Git、PlatformIO CLI（platformio.exe 或 pio）、Node.js 与 curl。
- 网络：目标节点处于同一局域网且可访问（参考 IP：192.168.7.121，HTTP 80 端口，WebSocket 81 端口）。

### 2. 克隆代码并检出协议基线分支
```bash
git clone https://github.com/pauleec/esp8266_milight_hub.git
cd esp8266_milight_hub
git fetch origin
git checkout pr/remote-protocols-all15
git log -n 3 --oneline
```
测试前端界面、区位图或灯具目录功能时，请使用独立分支或目录检出 pr/web2-ui-bridge，以保持纯固件协议测试基线一致。

### 3. 编译 [env:esp32]
```bash
platformio run -e esp32
```
编译输出文件路径：.pio/build/esp32/firmware.bin

### 4. OTA 刷写与统一基线校验
```bash
HUB_IP="192.168.7.121"
curl -sS -X PUT -H "Content-Type: application/json" -d '{"listen_repeats":0}' "http://${HUB_IP}/settings"
curl -sS -i --http1.1 -H "Expect:" -F "image=@.pio/build/esp32/firmware.bin;filename=firmware.bin;type=application/octet-stream" "http://${HUB_IP}/firmware"
sleep 16
curl -sS -X PUT -H "Content-Type: application/json" -d '{"listen_repeats":3}' "http://${HUB_IP}/settings"
curl -sS "http://${HUB_IP}/about"
```
测试开始前须确认 patch_rev 为 "all-proto-v13"、dual_rx_active 为 true、core0_task_active 为 true、csn_pin 为 15、ce_pin 为 16 且 queue_stats.dropped_packets 为 0。

### 5. 日志记录与联合验证
遥控器测试期间运行 `node tools/log_ios_remotes.mjs 192.168.7.121` 生成日志，并按 `tools/remote-test-checklist-template.md` 记录各项结果；灯具目录参考素材位于 `tools/miboxer-catalog/`。
