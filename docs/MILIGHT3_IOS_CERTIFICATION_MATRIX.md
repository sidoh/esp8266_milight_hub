# Mi-Light 3.0 iOS Carousel — Complete 17-Profile RF Certification Matrix

- **Target Hardware:** ESP32 (`esp8266_milight_hub` v1.13.0 + Dual-NRF24 Core 0 Sniffer)
- **Profiles Tested:** 17 / 17 (`100%` carousel coverage)
- **Undecoded RF Frames (`radio2.unknown_frames`):** `0` across all 17 profiles

## Certified Protocol & Bridge Device ID Map

| Seq | iOS Carousel Slot | Hardware Model | Hub `device_type` (`rt`) | iBox Device ID | Verdict | Notes & UI / RF Nuances |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `IMG_4805` (Round Cylinder) | iBox1 / 1-Zone CCT Lamp | `cct` | `0x09BA` (2490) | CERTIFIED | Exposes CCT-only UI (`ON/OFF`, `Bri +/-`, `Temp +/-`); decodes on Zone 1. |
| 2 | `IMG_4806` (10-Button Rect) | FUT005 (10-Key CCT) | `cct` | `0x09BA` (2490) | CERTIFIED | `ON`, `OFF`, `brightness_up/down`, `night_mode` verified; PL1167 dwell requires firm tap. |
| 3 | Left of `IMG_4805` (Black C-Arc) | FUT087 / FUT006 | `cct` | `0x09BA` (2490) | CERTIFIED | `ON`, `OFF`, `brightness_up` verified on `0x09BA` Zone 1. |
| 4 | `IMG_4804` (Teal C-Arc 4-Zone) | FUT091 (4-Zone CCT V2) | `fut091` | `0x093C` (2364) | CERTIFIED | Smooth `0..255` brightness, Master(0) + Zones 1–4, `night_mode`. |
| 5 | `IMG_4803` (Teal Ring 1-Zone) | FUT093 (1-Zone CCT V2) | `fut093` | `0x09BB` (2491) | CERTIFIED | Single-zone continuous `color_temp` (155..370) & `brightness` (0..255) on Master(0). |
| 6 | `IMG_4801` (Oval Half-Arc) | FUT022 (Oval CCT/Dimmer) | `fut021` | `0x09BD` (2493) | CERTIFIED | Half-arc wheel; smooth `brightness` & `color_temp` on Master(0). |
| 7 | `IMG_4802` (Oval Full-Circle) | FUT021 (Oval 360° CCT) | `fut021` | `0x09BE` (2494) | CERTIFIED | Continuous 360° wheel; `brightness`, `color_temp`, `brightness_up/down`. |
| 8 | `IMG_4799` (Rainbow + 3 Keys) | FUT098 / FUT027 | `rgb` | `0x09C0` (2496) | CERTIFIED | `ON/OFF`, `hue`, `brightness_up`, `next_mode`, `previous_mode`, `mode_speed_up/down`. |
| 9 | `IMG_4798` (Dark Grid 1-Zone) | FUT028 (Discrete W/R/G/B) | `rgbw` | `0x09C1` (2497) | CERTIFIED (WIRE ALIAS) | Reuses `rgbw` `0xB0` frame: discrete `W+/-, R+/-, G+/-, B+/-` keys map over `Zone 1..4 ON/OFF` (`0x03..0x0A`). |
| 10 | `IMG_4797` (Dark Grid 4-Zone) | FUT095 (4-Zone RGBW Keys) | `rgbw` | `0x09C2` (2498) | CERTIFIED | Verified `Master(0) ON`, Zones 1–4, `hue`, `set_white`, `mode`, `mode_speed_up/down`. |
| 11 | Right of `IMG_4798` (C-Arc RGB) | FUT025 (1-Zone RGB C-Arc) | `rgb` | `0x09C0` (2496) | CERTIFIED | Single-zone RGB (`hue`, `brightness_up/down`, `next/prev_mode`, `mode_speed_up/down`). |
| 12 | `IMG_4796` (Yellow 4-Zone Pads)| FUT096 (4-Zone RGBW Touch) | `rgbw` | `0x09C2` (2498) | CERTIFIED | Shares `0x09C2` with FUT095 (#10); Zones 1–4, `hue`, `set_white`, `brightness`, `mode`, `speed`. |
| 13 | `IMG_4800` (Oval Rainbow Ring) | FUT020 + FUT021 Hybrid | `fut020` / `fut021` | `0x09BF` (2495) | CERTIFIED | Center/wheel/bri emit `fut020`; right-side Venn (`ON`) & Bulb (`OFF`) emit `fut021`. |
| 14 | 8-Zone RGB+CCT Handheld | FUT089 / B8 | `fut089` | `0x0945` (2373) | CERTIFIED | Patched `cmd == 0x04` (`button_id:4`) in `FUT089PacketFormatter.cpp` to decode Saturation in CCT state. |
| 15 | 4-Zone RGB+CCT Handheld | FUT092 / B4 / T4 | `rgb_cct` | `0x0943` (2371) | CERTIFIED | Full `hue`, `saturation` (0..100), `color_temp` (153..370), `brightness` (0..255), `mode`. |
| 16 | 4-Zone CCT 4-Way Cross | FUT007 / FUT006 | `cct` | `0x09BA` (2490) | CERTIFIED | Master(0) + Zones 1–4, `brightness_up`, `temperature_up/down`, `night_mode`. |
| 17 | 99-Channel LCD Commercial | FUT090 | `fut090` | `0x0944` (2372) | CERTIFIED | Both Colorwheel view and 4-way Arrow + `SO` D-Pad view verified. |