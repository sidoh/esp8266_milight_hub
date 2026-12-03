# ESP32 Dual-Radio (all-proto-v13) Build & Verification Guide (EN / 中文)

- Repository: https://github.com/pauleec/esp8266_milight_hub.git
- Protocol PR branch: pr/remote-protocols-all15 (all-proto-v13 commit 9c362ec + compile_commands.json + tools/miboxer-catalog/)
- UI PR branch (separate): pr/web2-ui-bridge
- Reference Hub: 192.168.7.121 (HTTP :80, WebSocket :81), Radio 2 on CSN=15, CE=16

## English Guide

### 1. Prerequisites
- ESP32 DevKit (esp32doit-devkit-v1, 4 MB Flash) with primary MiLight radio and secondary nRF24L01+ radio (CSN=15, CE=16).
- Git, PlatformIO CLI (platformio.exe / pio), Node.js, and curl.
- Local network access to the hub (192.168.7.121).

### 2. Clone & Checkout
```bash
git clone https://github.com/pauleec/esp8266_milight_hub.git
cd esp8266_milight_hub
git fetch origin
git checkout pr/remote-protocols-all15
git log -n 2 --oneline
```

### 3. Build [env:esp32]
```bash
platformio run -e esp32
```
Binary output: .pio/build/esp32/firmware.bin

### 4. OTA Flash & Consistent Baseline
```bash
HUB_IP="192.168.7.121"
curl -sS -X PUT -H "Content-Type: application/json" -d '{"listen_repeats":0}' "http://${HUB_IP}/settings"
curl -sS -i --http1.1 -H "Expect:" -F "image=@.pio/build/esp32/firmware.bin;filename=firmware.bin;type=application/octet-stream" "http://${HUB_IP}/firmware"
sleep 16
curl -sS -X PUT -H "Content-Type: application/json" -d '{"listen_repeats":3}' "http://${HUB_IP}/settings"
curl -sS "http://${HUB_IP}/about"
```
Verify patch_rev is "all-proto-v13", dual_rx_active is true, core0_task_active is true, csn_pin is 15, ce_pin is 16, and queue_stats.dropped_packets is 0.

### 5. Logging
Run `node tools/log_ios_remotes.mjs 192.168.7.121` during tests and record results in `tools/remote-test-checklist-template.md`.

## 中文指南（简体中文）

### 1. 环境准备
- ESP32 开发板（esp32doit-devkit-v1，4 MB Flash），主 MiLight 无线电 + 第二颗 nRF24L01+ 无线电（CSN=15，CE=16）。
- Git、PlatformIO CLI（platformio.exe 或 pio）、Node.js 与 curl。
- 与节点处于同一局域网（参考 IP：192.168.7.121，HTTP 80 端口，WebSocket 81 端口）。

### 2. 克隆与切换分支
```bash
git clone https://github.com/pauleec/esp8266_milight_hub.git
cd esp8266_milight_hub
git fetch origin
git checkout pr/remote-protocols-all15
git log -n 2 --oneline
```

### 3. 编译 [env:esp32]
```bash
platformio run -e esp32
```
固件路径：.pio/build/esp32/firmware.bin

### 4. OTA 刷写与统一基线校验
```bash
HUB_IP="192.168.7.121"
curl -sS -X PUT -H "Content-Type: application/json" -d '{"listen_repeats":0}' "http://${HUB_IP}/settings"
curl -sS -i --http1.1 -H "Expect:" -F "image=@.pio/build/esp32/firmware.bin;filename=firmware.bin;type=application/octet-stream" "http://${HUB_IP}/firmware"
sleep 16
curl -sS -X PUT -H "Content-Type: application/json" -d '{"listen_repeats":3}' "http://${HUB_IP}/settings"
curl -sS "http://${HUB_IP}/about"
```
确认 patch_rev 为 "all-proto-v13"、dual_rx_active 为 true、core0_task_active 为 true、csn_pin 为 15、ce_pin 为 16 且 queue_stats.dropped_packets 为 0。

### 5. 测试记录
测试时运行 `node tools/log_ios_remotes.mjs 192.168.7.121`，并按 `tools/remote-test-checklist-template.md` 汇总结果。
