# Shared Remote & Outbound TX Test Checklist (all-proto-v13)

- Date / Time:
- Tester / Location:
- Hub IP: 192.168.7.121 (:80 HTTP / :81 WS)
- Branch / Commit: pr/remote-protocols-all15 / 9c362ec (or 1b9d33a / 4fc6a6d)
- Pre-Test /about: patch_rev= | dual_rx_active= | csn_pin=15 | ce_pin=16 | free_heap=
- Log File: tools/ios-remote-test-YYYY-MM-DD.jsonl

## 1. 11 Engines / 15 Remotes
| Engine | Remotes | RX OK | TX OK | Notes / Device IDs |
| :--- | :--- | :---: | :---: | :--- |
| rgbw | fut096, fut095 | [ ] | [ ] | |
| cct | fut007 | [ ] | [ ] | |
| rgb_cct | fut092 | [ ] | [ ] | |
| rgb | fut098 | [ ] | [ ] | |
| fut089 | B8 / fut089 (8-zone) | [ ] | [ ] | |
| fut091 | v2_cct (4-zone) | [ ] | [ ] | |
| fut020 | fut020 | [ ] | [ ] | |
| fut100 | fut100 (99-zone V2) | [ ] | [ ] | |
| fut021 | fut021 / fut022 | [ ] | [ ] | |
| fut093 | Scene CCT | [ ] | [ ] | |
| fut090 | 99-Ch LCD | [ ] | [ ] | |

## 2. iOS 99-Zone (fut090) Top-Right Pad
- [ ] CH 99 ON/OFF & CH 00 (All) ON/OFF
- [ ] SELECT Modes 1..9
- [ ] Up:
- [ ] Down:
- [ ] Left:
- [ ] Right:
- [ ] Center S0:

## 3. Post-Test /about Summary
- rx_packets_decoded:
- self_echo_ignored:
- unknown_frames / last_unknown_rf:
- queue_stats (length / dropped_packets):
- Unmapped [CHECK CODE] entries:
