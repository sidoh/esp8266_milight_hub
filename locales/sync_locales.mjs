import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const hubRoot = path.resolve(__dirname, '..');
const suiteRoot = path.resolve(hubRoot, '..');
const haRoot = path.join(suiteRoot, 'ha-milight-remote-studio');
const hbRoot = path.join(suiteRoot, 'homebridge-milight-remote');

const zhExact = {
  // === Main HA Studio Topbar & Workflow Bar ===
  "Mi-Light Visual Remote & Panel Studio": "Mi-Light / MiBOXER \u53EF\u89C6\u5316\u9065\u63A7\u4E0E\u9762\u677F\u5B9A\u5236\u5DE5\u574A",
  "1:1 finger-aligned reticles & peelable capacitive stencils (": "1:1 \u89E6\u63A7\u7CBE\u51C6\u5BF9\u9F50\u6807\u7EBF\u4E0E\u53EF\u7C98\u8D34\u7535\u5BB9\u9762\u677F\u8D34\u819C\uFF08",
  "\uD83D\uDFE2 Physical RF": "\uD83D\uDFE2 \u5B9E\u4F53 2.4G \u5C04\u9891",
  "\uD83D\uDFE0 Virtual UI": "\uD83D\uDFE0 \u865A\u62DF\u754C\u9762\u64CD\u63A7",
  "Live Dispatch": "\u5B9E\u65F6\u6307\u4EE4\u4E0B\u53D1",
  "\uD83E\uDDE9 Sample Remotes & Stencils": "\uD83E\uDDE9 \u9065\u63A7\u5668\u4E0E\u8D34\u819C\u6837\u677F\u5E93",
  "\uD83E\uDE84 Recommend Remote": "\uD83E\uDE84 \u667A\u80FD\u9009\u578B\u5411\u5BFC",
  "\uD83C\uDFA8 Stencil Studio": "\uD83C\uDFA8 \u9762\u677F\u8D34\u819C\u8BBE\u8BA1\u5668",
  "\uD83D\uDD04 Sync Remotes": "\uD83D\uDD04 \u540C\u6B65\u9065\u63A7\u5668",
  "\u23F3 Syncing Hub\u2026": "\u23F3 \u6B63\u5728\u540C\u6B65\u7F51\u5173\u2026",
  "Hub #/remotes \u2197": "\u5C04\u9891\u7F51\u5173\u540E\u53F0 \u2197",
  "\uD83C\uDFE0 3D Twin \u2197": "\uD83C\uDFE0 3D \u6570\u5B57\u5B6A\u751F \u2197",
  "Loading registered remotes...": "\u6B63\u5728\u52A0\u8F7D\u5DF2\u6CE8\u518C\u7684\u9065\u63A7\u5668...",
  "\uD83E\uDDED What would you like to do today?": "\uD83E\uDDED \u4ECA\u5929\u60A8\u60F3\u4F53\u9A8C\u54EA\u9879\u529F\u80FD\uFF1F",
  "\uD83D\uDC4B What would you like to do today?": "\uD83D\uDC4B \u4ECA\u5929\u60A8\u60F3\u4F53\u9A8C\u54EA\u9879\u529F\u80FD\uFF1F",
  "(Bare Build Walkthrough, Templates, Device Mapping, POD Export)": "\uFF08\u7A7A\u767D\u9762\u677F\u5B9A\u5236\u3001\u6837\u677F\u5E93\u3001\u8BBE\u5907\u6620\u5C04\u30011:1 \u5370\u5237\u5BFC\u51FA\uFF09",
  "Pick a guided workflow below to jump straight in:": "\u9009\u62E9\u4E0B\u65B9\u4EFB\u4E00\u5411\u5BFC\u5DE5\u4F5C\u6D41\u5FEB\u901F\u5F00\u59CB\uFF1A",
  "Show 6 Workflows \u25BE": "\u5C55\u5F00 6 \u9879\u5DE5\u4F5C\u6D41 \u25BE",
  "Hide Options \u25B4": "\u6536\u8D77\u9009\u9879 \u25B4",
  "Browse Sample Remotes & Stencils": "\u6D4F\u89C8\u539F\u5382\u9065\u63A7\u5668\u4E0E\u5B9A\u5236\u8D34\u819C\u6837\u677F",
  "Recommend Remote for My Devices": "\u6839\u636E\u623F\u95F4\u8BBE\u5907\u667A\u80FD\u63A8\u8350\u9065\u63A7\u5668",
  "Build Remote from Bare Glass": "\u4ECE\u7A7A\u767D\u73BB\u7483\u9762\u677F\u4ECE\u96F6\u8BBE\u8BA1",
  "Map Buttons & Sliders to Devices": "\u5C06\u6309\u952E\u4E0E\u6ED1\u5757\u6620\u5C04\u81F3\u667A\u80FD\u8BBE\u5907",
  "Guided Studio Showcase": "\u4EA4\u4E92\u5F0F\u529F\u80FD\u5BFC\u89C8\u6F14\u793A",
  "1:1 Print Sheet & Luminous POD": "1:1 \u6253\u5370\u6821\u51C6\u9875\u4E0E\u591C\u5149\u6309\u9700\u5370\u5237 (POD)",

  // === Guided Path Tour Bar ===
  "Live 2.4 GHz RF vs Virtual Screen Reticles": "2.4 GHz \u5B9E\u4F53\u5C04\u9891\u4E0E\u865A\u62DF\u89E6\u63A7\u5B9E\u65F6\u5BF9\u6BD4",
  "Physical MiBoxer wall-panel touches glow Green (RF) while screen clicks/drags glow Amber (UI) with 1:1 finger tracking.": "\u89E6\u6478\u5B9E\u4F53 MiBOXER \u9762\u677F\u663E\u793A\u7EFF\u8272\u5149\u6807 (RF)\uFF0C\u5C4F\u5E55\u70B9\u51FB/\u6ED1\u52A8\u663E\u793A\u6A59\u8272\u5149\u6807 (UI)\uFF0C1:1 \u8FD8\u539F\u624B\u6307\u8F68\u8FF9\u3002",
  "Real-World Peel-Back Custom Stencils": "1:1 \u5B9A\u5236\u8D34\u819C\u6380\u89D2\u900F\u89C6\u5BF9\u6BD4",
  "Visual Button & Gesture Mapper (Zero YAML Required)": "\u53EF\u89C6\u5316\u6309\u952E\u4E0E\u591A\u51FB\u624B\u52BF\u6620\u5C04\uFF08\u96F6 YAML \u4EE3\u7801\uFF09",
  "Physical Finger Position Calibration": "\u5B9E\u4F53\u7535\u5BB9\u8272\u73AF\u4E0E\u6ED1\u5757\u624B\u6307\u4F4D\u7F6E\u6821\u51C6",
  "1:1 Millimeter SVG, 10 mm Ruler Print & POD JSON": "1:1 \u6BEB\u7C73\u7EA7\u77E2\u91CF SVG\u300110mm \u6807\u5C3A\u6253\u5370\u4E0E POD \u5BFC\u51FA",
  "Fullscreen Capacitive Stencil Studio": "\u5168\u5C4F\u7535\u5BB9\u9762\u677F\u8D34\u819C\u8BBE\u8BA1\u5DE5\u574A",
  "Design custom multi-zone room icons, mask unused buttons, and configure Step-Cycle (1 to 6) + Long-Hold pads.": "\u81EA\u5B9A\u4E49\u591A\u5206\u533A\u623F\u95F4\u56FE\u6807\u3001\u9690\u85CF\u95F2\u7F6E\u6309\u952E\uFF0C\u5E76\u914D\u7F6E 1\u20136 \u6863\u5FAA\u73AF\u4E0E\u957F\u6309\u529F\u80FD\u3002",
  "Open Stencil Studio": "\u6253\u5F00\u8D34\u819C\u8BBE\u8BA1\u5668",
  "\u25C0 Prev": "\u25C0 \u4E0A\u4E00\u6B65",
  "Next \u25B6": "\u4E0B\u4E00\u6B65 \u25B6",
  "Pulse Live Demo": "\u6F14\u793A\u5B9E\u65F6\u89E6\u63A7",
  "\u2715 Hide": "\u2715 \u9690\u85CF\u5BFC\u89C8",
  "Test 2x Double Tap": "\u6D4B\u8BD5 2x \u53CC\u51FB",
  "Highlight Calibration": "\u9AD8\u4EAE\u6821\u51C6\u9762\u677F",
  "Download 1:1 SVG": "\u4E0B\u8F7D 1:1 SVG",

  // === Left Sidebar & Remote Cards ===
  "1. Remotes & Stencils": "1. \u9065\u63A7\u5668\u4E0E\u5B9A\u5236\u9762\u677F",
  "\uD83E\uDDE9 All Samples": "\uD83E\uDDE9 \u5168\u90E8\u6837\u677F",
  "All": "\u5168\u90E8",
  "My Hub": "\u6211\u7684\u7F51\u5173",
  "\u2728 Samples": "\u2728 \u7CBE\u9009\u6837\u677F",
  "Capacitive Panel": "\u7535\u5BB9\u89E6\u63A7\u9762\u677F",
  "Handheld RF": "\u624B\u6301\u5C04\u9891\u9065\u63A7",
  "Idle \u2014 press remote or drag faceplate": "\u5F85\u673A\u4E2D \u2014 \u8BF7\u6309\u5B9E\u4F53\u9065\u63A7\u5668\u6216\u70B9\u51FB\u9762\u677F",

  // === Center Hardware Faceplate Stage ===
  "Hardware Faceplate": "\u786C\u4EF6\u9762\u677F\u4EA4\u4E92\u821E\u53F0",
  "Click or drag wheel, sliders, or stencil pads": "\u70B9\u51FB\u6216\u62D6\u52A8\u8272\u73AF\u3001\u6ED1\u5757\u6216\u5B9A\u5236\u6309\u952E",
  "\uD83D\uDFE0 Ready": "\uD83D\uDFE0 \u5C31\u7EEA",
  "\uD83D\uDFE2 RF Touch": "\uD83D\uDFE2 \u5B9E\u4F53\u5C04\u9891\u89E6\u63A7",
  "\uD83D\uDFE0 Virtual Click": "\uD83D\uDFE0 \u865A\u62DF\u5C4F\u5E55\u70B9\u51FB",
  "\uD83D\uDFE2 Paired Overlay": "\uD83D\uDFE2 \u5DF2\u7ED1\u5B9A\u8D34\u819C",
  "\u21C4 Bare": "\u21C4 \u539F\u5382\u9762\u677F",
  "\uD83D\uDCF1 Phone QR & Live 3D": "\uD83D\uDCF1 \u624B\u673A\u4E8C\u7EF4\u7801\u4E0E 3D",
  "\uD83C\uDF19 Fullscreen + Glow": "\uD83C\uDF19 \u5168\u5C4F\u4E0E\u591C\u5149\u9884\u89C8",
  "\uD83D\uDCE1 Bare Factory Hardware": "\uD83D\uDCE1 \u67E5\u770B\u539F\u5382\u786C\u4EF6",
  "\uD83E\uDE79 Peel Back Stencil": "\uD83E\uDE79 \u6380\u5F00\u8D34\u819C\u5BF9\u6BD4",
  "Peel back custom stencil to see original remote underneath": "\u6380\u5F00\u5B9A\u5236\u8D34\u819C\u4E00\u89D2\uFF0C\u900F\u89C6\u5E95\u90E8\u539F\u5382\u9065\u63A7\u5668",
  "Click corner to peel back stencil": "\u70B9\u51FB\u8FB9\u89D2\u6380\u5F00\u8D34\u819C",
  "Click corner to peel back custom stencil": "\u70B9\u51FB\u8FB9\u89D2\u6380\u5F00\u5B9A\u5236\u8D34\u819C",

  // === Right Inspector Tabs & Tab 1 (Button Mapper) ===
  "\uD83C\uDFAF 1. Button Mapper": "\uD83C\uDFAF 1. \u6309\u952E\u4E0E\u6ED1\u5757\u6620\u5C04",
  "\uD83D\uDD17 2. Hardware Link & Calibrate": "\uD83D\uDD17 2. \u5B9E\u4F53\u914D\u5BF9\u4E0E\u6821\u51C6",
  "\uD83D\uDDA8\uFE0F 3. Stencil & 1:1 Print / POD": "\uD83D\uDDA8\uFE0F 3. \u9762\u677F\u8BBE\u8BA1\u4E0E 1:1 \u6253\u5370",
  "\uD83D\uDCC4 4. YAML": "\uD83D\uDCC4 4. YAML \u914D\u7F6E",
  "Click any pad, zone, or wheel slice on the center faceplate to select it.": "\u8BF7\u70B9\u51FB\u4E2D\u95F4\u9762\u677F\u4E0A\u7684\u4EFB\u610F\u6309\u952E\u3001\u5206\u533A\u6216\u8272\u73AF\u5206\u6BB5\u8FDB\u884C\u9009\u62E9\u3002",
  "Step A \u2014 Choose Gesture & Click \u25B6 Test to Simulate Live": "\u6B65\u9AA4 A \u2014 \u9009\u62E9\u89E6\u63A7\u624B\u52BF\u5E76\u70B9\u51FB \u25B6 \u6D4B\u8BD5\u5B9E\u65F6\u6A21\u62DF",
  "\uD83D\uDC46 Single Tap (1x)": "\uD83D\uDC46 \u5355\u51FB (1x)",
  "\uD83D\uDC46 Single Tap (1\u00D7)": "\uD83D\uDC46 \u5355\u51FB (1\u00D7)",
  "Instant press": "\u5355\u6B21\u8F7B\u89E6\u7ACB\u5373\u89E6\u53D1",
  "\u270C\uFE0F Double Tap (2x)": "\u270C\uFE0F \u53CC\u51FB (2x)",
  "\u270C\uFE0F Double Tap (2\u00D7)": "\u270C\uFE0F \u53CC\u51FB (2\u00D7)",
  "Quick 2-press": "\u5FEB\u901F\u8FDE\u6309\u4E24\u6B21",
  "\uD83E\uDD1F Triple Tap (3x)": "\uD83E\uDD1F \u4E09\u8FDE\u51FB (3x)",
  "\uD83E\uDD1F Triple Tap (3\u00D7)": "\uD83E\uDD1F \u4E09\u8FDE\u51FB (3\u00D7)",
  "3-press scene": "\u8FDE\u6309\u4E09\u6B21\u89E6\u53D1\u573A\u666F",
  "\u23F1\uFE0F Long Hold": "\u23F1\uFE0F \u957F\u6309 (Hold)",
  "Hold ~0.7s": "\u6309\u4F4F\u7EA6 0.7 \u79D2",
  "\u25B6 Test": "\u25B6 \u6D4B\u8BD5",
  "Step B \u2014 Target Home Assistant Device & Action": "\u6B65\u9AA4 B \u2014 \u9009\u62E9\u76EE\u6807 Home Assistant \u8BBE\u5907\u4E0E\u52A8\u4F5C",
  "\uD83D\uDCA1 Lights": "\uD83D\uDCA1 \u706F\u5149",
  "\uD83C\uDF00 Fans": "\uD83C\uDF00 \u98CE\u6247",
  "\u2744\uFE0F Climate": "\u2744\uFE0F \u7A7A\u8C03/\u6E29\u63A7",
  "\uD83E\uDE9F Covers": "\uD83E\uDE9F \u7A97\u5E18/\u8F66\u5E93\u95E8",
  "\uD83D\uDD0C Switches": "\uD83D\uDD0C \u5F00\u5173/\u63D2\u5EA7",
  "\uD83C\uDFAC Scenes": "\uD83C\uDFAC \u573A\u666F",
  "\u25B6 Test Device": "\u25B6 \u6D4B\u8BD5\u8BBE\u5907",
  "\uD83D\uDD04 Toggle": "\uD83D\uDD04 \u5207\u6362\u5F00\u5173",
  "\uD83D\uDFE2 Turn ON": "\uD83D\uDFE2 \u5F00\u542F",
  "\u26AB Turn OFF": "\u26AB \u5173\u95ED",
  "\u2B06\uFE0F Open": "\u2B06\uFE0F \u6253\u5F00/\u5347\u8D77",
  "\u2B07\uFE0F Close": "\u2B07\uFE0F \u5173\u95ED/\u964D\u4E0B",
  "Toggle": "\u5207\u6362\u5F00\u5173",
  "Turn On": "\u5F00\u542F",
  "Turn Off": "\u5173\u95ED",
  "Open Cover": "\u6253\u5F00\u7A97\u5E18/\u95E8",
  "Close Cover": "\u5173\u95ED\u7A97\u5E18/\u95E8",
  "Optional automation label (auto-named if blank)": "\u53EF\u9009\u81EA\u52A8\u5316\u540D\u79F0\uFF08\u7559\u7A7A\u5219\u81EA\u52A8\u547D\u540D\uFF09",
  "\u2728 Save Mapping to HA": "\u2728 \u4FDD\u5B58\u6620\u5C04\u81F3 HA",
  "\uD83D\uDCBE Save Mapping to HA": "\uD83D\uDCBE \u4FDD\u5B58\u6620\u5C04\u81F3 HA",

  // === Tab 2 (Hardware Link & Calibration) ===
  "\uD83D\uDD17 Two-Way Physical Panel & Custom Stencil Pairing": "\uD83D\uDD17 \u5B9E\u4F53\u89E6\u63A7\u9762\u677F\u4E0E\u5B9A\u5236\u8D34\u819C\u53CC\u5411\u7ED1\u5B9A",
  "Pair a custom stencil exclusively with its matching base hardware shell so physical 2.4 GHz touches animate your custom stencil & peel-back view.": "\u5C06\u5B9A\u5236\u8D34\u819C\u4E0E\u5BF9\u5E94\u7684\u539F\u5382\u5B9E\u4F53\u9762\u677F\u4E13\u5C5E\u7ED1\u5B9A\uFF0C\u4F7F 2.4 GHz \u5B9E\u4F53\u89E6\u6478\u540C\u6B65\u9A71\u52A8\u5B9A\u5236\u8D34\u819C\u4E0E\u6380\u89D2\u89C6\u56FE\u3002",
  "\uD83C\uDFAF Physical Capacitive Wheel & Slider Calibration": "\uD83C\uDFAF \u5B9E\u4F53\u7535\u5BB9\u8272\u73AF\u4E0E\u6ED1\u5757\u6821\u51C6",
  "Open Custom View \u2192": "\u6253\u5F00\u5B9A\u5236\u89C6\u56FE \u2192",
  "Unlink": "\u89E3\u9664\u7ED1\u5B9A",
  "+ New Stencil": "+ \u65B0\u5EFA\u8D34\u819C",
  "Link & Open": "\u7ED1\u5B9A\u5E76\u6253\u5F00",
  "Reset": "\u91CD\u7F6E",
  "12 o'clock (Top)": "12 \u70B9\u949F\u65B9\u5411\uFF08\u9876\u90E8\uFF09",
  "3 o'clock (Right)": "3 \u70B9\u949F\u65B9\u5411\uFF08\u53F3\u4FA7\uFF09",
  "Left / Bottom End:": "\u5DE6\u7AEF / \u5E95\u7AEF\uFF1A",
  "Right / Top End:": "\u53F3\u7AEF / \u9876\u7AEF\uFF1A",
  "Lock Left End \u2192": "\u9501\u5B9A\u5DE6\u7AEF \u2192",
  "Save Right End \u2713": "\u4FDD\u5B58\u53F3\u7AEF \u2713",
  "Finish": "\u5B8C\u6210",
  "Cancel": "\u53D6\u6D88",

  // === Tab 3 & 4 (Print / POD & YAML) ===
  "\uD83D\uDDA8\uFE0F Stencil Designer & 1:1 Millimeter Print / POD": "\uD83D\uDDA8\uFE0F \u9762\u677F\u8D34\u819C\u8BBE\u8BA1\u5668\u4E0E 1:1 \u6BEB\u7C73\u7EA7\u6309\u9700\u5370\u5237 (POD)",
  "Design full custom stencils or export calibrated 1:1 vector decals.": "\u81EA\u7531\u8BBE\u8BA1\u5168\u5B9A\u5236\u9762\u677F\u8D34\u819C\uFF0C\u6216\u5BFC\u51FA\u7CBE\u51C6\u6821\u51C6\u7684 1:1 \u6BEB\u7C73\u7EA7\u77E2\u91CF\u8D34\u7EB8\u6587\u4EF6\u3002",
  "\uD83C\uDFA8 Launch Fullscreen Stencil Studio": "\uD83C\uDFA8 \u542F\u52A8\u5168\u5C4F\u9762\u677F\u8D34\u819C\u8BBE\u8BA1\u5668",
  "\uD83C\uDFA8 Edit Stencil": "\uD83C\uDFA8 \u7F16\u8F91\u8D34\u819C",
  "Overlay & Accessibility Theme": "\u9762\u677F\u8D34\u819C\u4E0E\u65E0\u969C\u788D\u5927\u5B57\u4E3B\u9898",
  "Standard Overlay": "\u6807\u51C6\u9762\u677F\u8D34\u819C",
  "High-Contrast Labels": "\u9AD8\u5BF9\u6BD4\u5EA6\u6807\u8BC6",
  "Large-Print / Accessibility": "\u5927\u5B57\u53F7 / \u9002\u8001\u5316\u65E0\u969C\u788D\u6A21\u5F0F",
  "Print / Sticker Material": "\u8D34\u819C / \u8D34\u7EB8\u5370\u5237\u6750\u8D28",
  "Peelable / Repositionable Matte Vinyl": "\u53EF\u53CD\u590D\u63ED\u8D34\u54D1\u5149\u80CC\u80F6\u819C",
  "Permanent Matte Vinyl": "\u6C38\u4E45\u578B\u54D1\u5149\u80CC\u80F6\u819C",
  "Laminated PET Decal": "\u8986\u819C\u8010\u78E8 PET \u9762\u677F\u8D34",
  "Die-Cut Stencil": "\u6A21\u5207\u9542\u7A7A\u9762\u677F\u8D34\u819C",
  "Quick Badge Target": "\u5FEB\u6377\u89D2\u6807\u76EE\u6807\u952E\u4F4D",
  "Quick Badge Icon & Text": "\u5FEB\u6377\u56FE\u6807\u4E0E\u6587\u5B57",
  "None": "\u65E0",
  "Set": "\u5E94\u7528",
  "\u2B07 Download 1:1 SVG": "\u2B07 \u4E0B\u8F7D 1:1 SVG",
  "\u2B07 Download 1:1 Stencil Cut SVG": "\u2B07 \u4E0B\u8F7D 1:1 \u6A21\u5207\u5200\u7EBF SVG",
  "\uD83D\uDDA8\uFE0F Print Sheet (10mm Ruler)": "\uD83D\uDDA8\uFE0F \u6253\u5370\u6821\u51C6\u9875\uFF08\u542B 10mm \u6807\u5C3A\uFF09",
  "\uD83D\uDCE6 Download POD JSON": "\uD83D\uDCE6 \u4E0B\u8F7D POD \u8BA2\u5355 JSON",
  "\uD83D\uDCCB Copy POD JSON": "\uD83D\uDCCB \u590D\u5236 POD JSON",
  "10 mm \u00D7 10 mm Scale Check Box (Measure with ruler before cutting)": "10 mm \u00D7 10 mm \u6BD4\u4F8B\u6821\u9A8C\u65B9\u6846\uFF08\u88C1\u5207\u524D\u8BF7\u7528\u76F4\u5C3A\u6838\u5BF9\uFF09",
  "Optional Home Assistant Automation YAML (updates live from Tab 1):": "\u53EF\u9009 Home Assistant \u81EA\u52A8\u5316 YAML\uFF08\u968F\u6807\u7B7E\u9875 1 \u5B9E\u65F6\u66F4\u65B0\uFF09\uFF1A",
  "\uD83D\uDCCB Copy YAML": "\uD83D\uDCCB \u590D\u5236 YAML",
  "\uD83D\uDCE1 Fire Virtual Event": "\uD83D\uDCE1 \u53D1\u9001\u865A\u62DF\u89E6\u53D1\u4E8B\u4EF6",

  // === Sample Remotes & Custom Stencil Lab Modal ===
  "\uD83E\uDDE9 Sample Remotes & Custom Stencil Lab": "\uD83E\uDDE9 \u539F\u5382\u9065\u63A7\u5668\u4E0E 1:1 \u5B9A\u5236\u8D34\u819C\u6837\u677F\u5B9E\u9A8C\u5BA4",
  "Select a factory MiBOXER base remote on the left to inspect its original hardware alongside custom 1:1 mm stencil overlays.": "\u5728\u5DE6\u4FA7\u9009\u62E9\u4EFB\u610F MiBOXER \u539F\u5382\u57FA\u7840\u9065\u63A7\u5668\uFF0C\u76F4\u89C2\u5BF9\u6BD4\u539F\u5382\u786C\u4EF6\u5916\u89C2\u4E0E\u914D\u5957 1:1 \u6BEB\u7C73\u7EA7\u5B9A\u5236\u9762\u677F\u8D34\u819C\u3002",
  "\u2715 Close": "\u2715 \u5173\u95ED",
  "Close": "\u5173\u95ED",
  "Sliders": "\u5E26\u6ED1\u5757/\u65CB\u94AE",
  "Zones": "\u591A\u5206\u533A",
  "starter": "\u57FA\u7840\u6A21\u677F",
  "Factory Base Hardware": "\u539F\u5382\u57FA\u7840\u786C\u4EF6",
  "1 Starter Layout": "1 \u6B3E\u57FA\u7840\u5E03\u5C40\u6A21\u677F",
  "\u270F\uFE0F Design Preview": "\u270F\uFE0F \u8BBE\u8BA1\u9884\u89C8\u6A21\u5F0F",
  "\uD83E\uDDEA Test Sample Interactive": "\uD83E\uDDEA \u4EA4\u4E92\u5F0F\u6837\u677F\u6D4B\u8BD5",
  "\uD83C\uDFA8 Customise & Save for POD": "\uD83C\uDFA8 \u6DF1\u5EA6\u5B9A\u5236\u5E76\u4FDD\u5B58 (POD)",
  "Selected on Stage": "\u5F53\u524D\u821E\u53F0\u5C55\u793A\u4E2D",
  "\uD83E\uDDEA Test on Stage": "\uD83E\uDDEA \u5728\u821E\u53F0\u6D4B\u8BD5\u4EA4\u4E92",
  "\uD83E\uDDEA Test": "\uD83E\uDDEA \u6D4B\u8BD5",
  "\u270F\uFE0F Customise & Save": "\u270F\uFE0F \u5B9A\u5236\u5E76\u4FDD\u5B58",
  "\u2696\uFE0F Side-by-Side Compare": "\u2696\uFE0F \u539F\u5382\u4E0E\u5B9A\u5236\u5E76\u6392\u5BF9\u6BD4",
  "\uD83C\uDFA8 Stencil Overlay": "\uD83C\uDFA8 \u4EC5\u770B\u5B9A\u5236\u8D34\u819C",
  "+ 1:1 Stencil": "+ 1:1 \u5B9A\u5236\u8D34\u819C",
  "Sample stencil template": "\u5B9A\u5236\u9762\u677F\u8D34\u819C\u6837\u677F",
  "Default pad and zone layout ready for custom 1:1 mm stencil design": "\u9ED8\u8BA4\u89E6\u63A7\u952E\u4F4D\u4E0E\u5206\u533A\u5E03\u5C40\uFF0C\u53EF\u76F4\u63A5\u7528\u4E8E 1:1 \u6BEB\u7C73\u7EA7\u9762\u677F\u5B9A\u5236",
  "Tap buttons, scrub sliders, or toggle between Factory Base & Stencil Overlay.": "\u70B9\u51FB\u6309\u952E\u3001\u6ED1\u52A8\u89E6\u63A7\u6761\uFF0C\u6216\u5728\u53F3\u4FA7\u5207\u6362\u201C\u539F\u5382\u786C\u4EF6 / \u5B9A\u5236\u8D34\u819C\u201D\u5BF9\u6BD4\u89C6\u56FE\u3002",

  // === Fullscreen Stencil Studio (Facia Designer) ===
  "1. Design Stencil": "1. \u9762\u677F\u8D34\u819C\u8BBE\u8BA1",
  "2. Interactive Test": "2. \u5B9E\u65F6\u4EA4\u4E92\u6D4B\u8BD5",
  "\u2728 Glow All": "\u2728 \u5168\u90E8\u591C\u5149",
  "\uD83C\uDF9B\uFE0F Gestures & Segments": "\uD83C\uDF9B\uFE0F \u624B\u52BF\u4E0E\u5206\u6BB5",
  "Custom Remote Name:": "\u5B9A\u5236\u9065\u63A7\u5668\u540D\u79F0\uFF1A",
  "Custom Remote Name": "\u5B9A\u5236\u9065\u63A7\u5668\u540D\u79F0",
  "\uD83E\uDDE9 Sample": "\uD83E\uDDE9 \u6837\u677F",
  "\uD83D\uDEE0\uFE0F Work in Progress": "\uD83D\uDEE0\uFE0F \u8BBE\u8BA1\u8349\u7A3F",
  "\u2705 In Production / Configured": "\u2705 \u5DF2\u6295\u7528 / \u5DF2\u914D\u7F6E",
  "Map/Relay to Already Configured Remote:": "\u6620\u5C04/\u8F6C\u53D1\u81F3\u5DF2\u914D\u7F6E\u7684\u5B9E\u4F53\u9065\u63A7\u5668\uFF1A",
  "Direct (No Relay)": "\u76F4\u8FDE\uFF08\u4E0D\u8F6C\u53D1\uFF09",
  "\uD83E\uDDFC Bare Panel": "\uD83E\uDDFC \u6E05\u7A7A\u4E3A\u7A7A\u767D\u9762\u677F",
  "Templates:": "\u5FEB\u901F\u6A21\u677F\uFF1A",
  "Expand All": "\u5168\u90E8\u5C55\u5F00",
  "Collapse": "\u5168\u90E8\u6298\u53E0",
  "1. Segment Wheels & Bars (Buttons or Sliders)": "1. \u89E6\u63A7\u73AF\u4E0E\u6ED1\u5757\u5206\u6BB5\u8BBE\u7F6E\uFF08\u6309\u952E\u6216\u6ED1\u5757\uFF09",
  "2. Surface Theme & Print Palette": "2. \u9762\u677F\u6750\u8D28\u4E3B\u9898\u4E0E\u5370\u5237\u914D\u8272",
  "Theme Preset": "\u9762\u677F\u914D\u8272\u9884\u8BBE",
  "Glass": "\u73BB\u7483\u5E95\u8272",
  "Keycap Fill": "\u6309\u952E\u586B\u5145",
  "Cut/Border": "\u5200\u7EBF/\u8FB9\u6846",
  "Icon/Text Ink": "\u56FE\u6807/\u6587\u5B57\u6CB9\u58A8",
  "Default Pad Style": "\u9ED8\u8BA4\u6309\u952E\u6837\u5F0F",
  "Filled Keycap": "\u5B9E\u5FC3\u6309\u952E\u5757",
  "Crisp Dark Badge (Best on Graphics)": "\u6DF1\u8272\u9AD8\u6E05\u5FBD\u7AE0\uFF08\u9002\u5408\u56FE\u6848\u80CC\u666F\uFF09",
  "Crisp Dark Badge (High Contrast)": "\u6DF1\u8272\u9AD8\u6E05\u5FBD\u7AE0\uFF08\u9AD8\u5BF9\u6BD4\u5EA6\uFF09",
  "Solid White Badge (High Contrast)": "\u7EAF\u767D\u9AD8\u5BF9\u6BD4\u5EA6\u5FBD\u7AE0",
  "Crisp Stencil Outline": "\u7CBE\u7EC6\u7EBF\u6846\u8F6E\u5ED3",
  "Crisp Outline": "\u7CBE\u7EC6\u7EBF\u6846",
  "Frameless Icon + Label": "\u65E0\u8FB9\u6846\u56FE\u6807 + \u6587\u5B57",
  "Icon + Label Only": "\u4EC5\u56FE\u6807 + \u6587\u5B57",
  "Mask / Blank Unused Slot": "\u906E\u853D / \u7559\u767D\u672A\u7528\u6309\u952E",
  "Background Colour": "\u80CC\u666F\u989C\u8272",
  "Boundary Line Colour": "\u8FB9\u6846\u7EBF\u989C\u8272",
  "\uD83D\uDDBC\uFE0F Custom Background Graphic": "\uD83D\uDDBC\uFE0F \u81EA\u5B9A\u4E49\u80CC\u666F\u56FE\u6848",
  "\uD83C\uDFA8 Or pick a Built-In Accessible / Showcase Artwork\u2026": "\uD83C\uDFA8 \u6216\u9009\u62E9\u5185\u7F6E\u7CBE\u9009 / \u65E0\u969C\u788D\u827A\u672F\u5E95\u56FE\u2026",
  "Fit Mode": "\u5E95\u56FE\u9002\u914D\u65B9\u5F0F",
  "Cover (Fill Glass)": "\u94FA\u6EE1\u6574\u5757\u73BB\u7483 (Cover)",
  "Contain (Whole Image)": "\u5B8C\u6574\u663E\u793A\u56FE\u7247 (Contain)",
  "Stretch 1:1": "1:1 \u62C9\u4F38",
  "Panel Header Title": "\u9762\u677F\u9876\u90E8\u6807\u9898",
  "Default Stencil Font": "\u9ED8\u8BA4\u9762\u677F\u5B57\u4F53",
  "Luminous Glow Ink": "\u9536\u94DD\u9178\u76D0\u591C\u5149\u6CB9\u58A8 (Glow)",
  "\u2728 Glow Everything": "\u2728 \u5168\u9762\u677F\u5F00\u542F\u591C\u5149",
  "\u2715 Clear Glow": "\u2715 \u6E05\u9664\u591C\u5149",
  "\uD83C\uDF19 Test in Dark": "\uD83C\uDF19 \u6697\u5BA4\u591C\u5149\u9884\u89C8",
  "Outer Boundary": "\u5916\u6846\u8F6E\u5ED3\u7EBF",
  "Header / Title": "\u9876\u90E8\u6807\u9898",
  "All Buttons, Wheel & Sliders": "\u6240\u6709\u6309\u952E\u3001\u8272\u73AF\u4E0E\u6ED1\u5757",
  "Pure Monochrome / B&W Ink": "\u7EAF\u9ED1\u767D\u5355\u8272\u5370\u5237\u6A21\u5F0F",
  "Show Unused / Unconfigured Buttons": "\u663E\u793A\u672A\u914D\u7F6E\u7684\u95F2\u7F6E\u6309\u952E",
  "Show Status LED Pinhole": "\u4FDD\u7559\u72B6\u6001\u6307\u793A\u706F\u900F\u5149\u5B54",
  "\uD83D\uDCF1 Mobile Fullscreen Test QR": "\uD83D\uDCF1 \u624B\u673A\u5168\u5C4F\u6D4B\u8BD5\u4E8C\u7EF4\u7801",
  "Continuous Touch Surface Selected": "\u5DF2\u9009\u4E2D\u8FDE\u7EED\u89E6\u63A7\u533A\u57DF",
  "\u26A1 Split as Variable Sliders": "\u26A1 \u62C6\u5206\u4E3A\u591A\u6BB5\u65E0\u7EA7\u6ED1\u5757",
  "Split as Tap/Hold Buttons": "\u62C6\u5206\u4E3A\u72EC\u7ACB\u70B9\u6309/\u957F\u6309\u6309\u952E",
  "Slot Function & Touch Behaviour": "\u952E\u4F4D\u529F\u80FD\u4E0E\u89E6\u63A7\u884C\u4E3A",
  "\uD83D\uDD18 Tap": "\uD83D\uDD18 \u70B9\u6309",
  "\uD83D\uDD00 Toggle": "\uD83D\uDD00 \u5F00\u5173\u5207\u6362",
  "\uD83D\uDD22 Step Cycle": "\uD83D\uDD22 \u591A\u6863\u5FAA\u73AF",
  "\uD83C\uDF9A\uFE0F X\u2013Y% Slider": "\uD83C\uDF9A\uFE0F X\u2013Y% \u533A\u95F4\u6ED1\u5757",
  "Main Label (Line 1)": "\u4E3B\u6807\u7B7E\uFF08\u7B2C 1 \u884C\uFF09",
  "Sub-Label (Line 2)": "\u526F\u6807\u7B7E\uFF08\u7B2C 2 \u884C\uFF09",
  "Label & Icon Colour": "\u6587\u5B57\u4E0E\u56FE\u6807\u989C\u8272",
  "Icon Placement": "\u56FE\u6807\u6392\u7248\u4F4D\u7F6E",
  "\u2B05\uFE0F Left of Text": "\u2B05\uFE0F \u6587\u5B57\u5DE6\u4FA7",
  "\u27A1\uFE0F Right of Text": "\u27A1\uFE0F \u6587\u5B57\u53F3\u4FA7",
  "\u2B06\uFE0F Above Text": "\u2B06\uFE0F \u6587\u5B57\u4E0A\u65B9",
  "\u2B07\uFE0F Below Text": "\u2B07\uFE0F \u6587\u5B57\u4E0B\u65B9",
  "\uD83D\uDD24 Text Only (No Icon)": "\uD83D\uDD24 \u4EC5\u6587\u5B57\uFF08\u65E0\u56FE\u6807\uFF09",
  "Slot Font": "\u952E\u4F4D\u5B57\u4F53",
  "Panel Default": "\u8DDF\u968F\u9762\u677F\u9ED8\u8BA4",
  "Size %": "\u5B57\u53F7\u7F29\u653E %",
  "Right / Far-End Secondary Icon (Dual Mode)": "\u53F3\u7AEF / \u8FDC\u7AEF\u526F\u56FE\u6807\uFF08\u53CC\u56FE\u6807\u6A21\u5F0F\uFF09",
  "Slot Visibility / Style": "\u952E\u4F4D\u663E\u793A\u6837\u5F0F",
  "Button Icon Library": "\u667A\u80FD\u5BB6\u5C45\u56FE\u6807\u5E93",
  "Print 1:1 Stencil Sheet": "\u6253\u5370 1:1 \u9762\u677F\u6821\u51C6\u9875",
  "Download POD Spec JSON": "\u4E0B\u8F7D POD \u751F\u4EA7\u89C4\u683C JSON",
  "Save as New Copy": "\u53E6\u5B58\u4E3A\u65B0\u526F\u672C",
  "\uD83D\uDCDD Save WIP Draft": "\uD83D\uDCDD \u4FDD\u5B58\u8349\u7A3F",
  "\uD83D\uDE80 Publish & QR Code": "\uD83D\uDE80 \u53D1\u5E03\u5E76\u751F\u6210\u4E8C\u7EF4\u7801",
  "\u2705 Save": "\u2705 \u4FDD\u5B58",

  // === Guided Selector Wizard & QR Modals ===
  "\uD83E\uDDED Guided Smart Remote Selector & Auto-Builder": "\uD83E\uDDED \u667A\u80FD\u9065\u63A7\u5668\u9009\u578B\u4E0E\u81EA\u52A8\u751F\u6210\u5411\u5BFC",
  "Tell us what the remote controls and where it lives \u2014 we size the sliders/buttons, pick the best template & generate a live QR or wall stencil!": "\u9009\u62E9\u53D7\u63A7\u8BBE\u5907\u4E0E\u5B89\u88C5\u573A\u666F \u2014 \u7CFB\u7EDF\u5C06\u81EA\u52A8\u5339\u914D\u6700\u4F73 MiBOXER \u539F\u5382\u578B\u53F7\u5E76\u751F\u6210\u4E13\u5C5E\u8D34\u819C\u4E0E\u624B\u673A\u4E8C\u7EF4\u7801\uFF01",
  "Step 1 \u2014 What is this remote for?": "\u7B2C 1 \u6B65 \u2014 \u6B64\u9065\u63A7\u5668\u7528\u4E8E\u63A7\u5236\u4EC0\u4E48\uFF1F",
  "\uD83C\uDFE0 Specific Room": "\uD83C\uDFE0 \u5355\u4E2A\u623F\u95F4",
  "\u26A1 Functional Group": "\u26A1 \u529F\u80FD\u8BBE\u5907\u7EC4",
  "\uD83C\uDF9B\uFE0F Custom Mix": "\uD83C\uDF9B\uFE0F \u81EA\u7531\u7EC4\u5408",
  "Step 2 \u2014 How will this remote be placed & used?": "\u7B2C 2 \u6B65 \u2014 \u9065\u63A7\u5668\u5982\u4F55\u5B89\u88C5\u4E0E\u4F7F\u7528\uFF1F",
  "\uD83D\uDDBC\uFE0F Wall Panel": "\uD83D\uDDBC\uFE0F \u5899\u9762\u89E6\u63A7\u9762\u677F",
  "Entryway glass + POD stencil": "\u5165\u6237\u94A2\u5316\u73BB\u7483 + 1:1 \u5B9A\u5236\u8D34\u819C",
  "\uD83D\uDECB\uFE0F Sofa / Bedside": "\uD83D\uDECB\uFE0F \u6C99\u53D1 / \u5E8A\u5934\u968F\u624B\u63A7",
  "Handheld or rotary puck": "\u624B\u6301\u9065\u63A7\u5668\u6216\u667A\u80FD\u65CB\u94AE",
  "\uD83D\uDCF1 Phone QR Kiosk": "\uD83D\uDCF1 \u624B\u673A\u626B\u7801\u5168\u5C4F\u63A7",
  "Zero-hardware Wi-Fi remote": "\u96F6\u786C\u4EF6\u5C40\u57DF\u7F51\u7F51\u9875\u9065\u63A7",
  "Pick a preset above or tick controls on the left to build your tailored remote!": "\u8BF7\u5728\u4E0A\u65B9\u9009\u62E9\u573A\u666F\u9884\u8BBE\u6216\u5728\u5DE6\u4FA7\u52FE\u9009\u53D7\u63A7\u8BBE\u5907\uFF0C\u7ACB\u5373\u751F\u6210\u5B9A\u5236\u9065\u63A7\u65B9\u6848\uFF01",
  "Clear": "\u6E05\u7A7A",
  "Wall Mounting": "\u5899\u9762\u6697\u76D2/\u78C1\u5438\u5B89\u88C5",
  "Sofa / Bedside Ergonomics": "\u5BA2\u5385\u6C99\u53D1 / \u5E8A\u5934\u624B\u6301",
  "Fullscreen Phone QR": "\u624B\u673A\u626B\u7801\u5168\u5C4F\u9065\u63A7",
  "\uD83D\uDCF1 Publish & Scan QR": "\uD83D\uDCF1 \u53D1\u5E03\u5E76\u626B\u7801\u4F7F\u7528",
  "\uD83D\uDCC2 My Work-In-Progress & Published Remotes": "\uD83D\uDCC2 \u6211\u7684\u8349\u7A3F\u7BB1\u4E0E\u5DF2\u53D1\u5E03\u7F51\u9875\u9065\u63A7\u5668",
  "Pick up any saved stencil draft to finish and perfect it, or publish & open its QR code for phones and tablets.": "\u7EE7\u7EED\u7F16\u8F91\u5DF2\u4FDD\u5B58\u7684\u9762\u677F\u8BBE\u8BA1\u8349\u7A3F\uFF0C\u6216\u4E00\u952E\u751F\u6210\u5C40\u57DF\u7F51\u624B\u673A/\u5E73\u677F\u5168\u5C4F\u63A7\u5236\u4E8C\u7EF4\u7801\uFF01",
  "Scan the QR code on any phone, tablet, or wall kiosk on your LAN to launch this exact remote full-screen.": "\u4F7F\u7528\u5C40\u57DF\u7F51\u5185\u7684\u624B\u673A\u3001\u5E73\u677F\u6216\u5899\u9762\u4E2D\u63A7\u5C4F\u626B\u63CF\u4E8C\u7EF4\u7801\uFF0C\u5373\u53EF\u5168\u5C4F\u6253\u5F00\u6B64\u5B9A\u5236\u9065\u63A7\u5668\uFF08100% \u672C\u5730\u8FD0\u884C\uFF09\u3002",
  "\u2705 Ready for Phone / Tablet / Browser Fullscreen": "\u2705 \u5DF2\u5C31\u7EEA\uFF1A\u652F\u6301\u624B\u673A / \u5E73\u677F / \u6D4F\u89C8\u5668\u5168\u5C4F\u9065\u63A7",
  "Direct Web Remote Link:": "\u5C40\u57DF\u7F51\u76F4\u8FDE\u7F51\u5740\uFF1A",
  "\uD83D\uDCCB Copy": "\uD83D\uDCCB \u590D\u5236",
  "\uD83D\uDCF1 Launch Fullscreen Web Remote Now": "\uD83D\uDCF1 \u7ACB\u5373\u5168\u5C4F\u6253\u5F00\u7F51\u9875\u9065\u63A7\u5668",
  "\u270F\uFE0F Continue Editing": "\u270F\uFE0F \u7EE7\u7EED\u7F16\u8F91",
  "\uD83D\uDE80 Publish": "\uD83D\uDE80 \u53D1\u5E03",
  "\uD83D\uDCF1 Open Remote": "\uD83D\uDCF1 \u6253\u5F00\u9065\u63A7",
  "\uD83D\uDD17 QR Code": "\uD83D\uDD17 \u4E8C\u7EF4\u7801",
  "Delete": "\u5220\u9664",

  // === Homebridge UI & 3D Smart Home Twin ===
  "\uD83C\uDFAF 2. 3D Sandbox Mapper": "\uD83C\uDFAF 2. 3D \u6C99\u76D2\u6620\u5C04\u5668",
  "\u26A1 3. Real-World Mapper": "\u26A1 3. \u5B9E\u4F53\u8BBE\u5907\u6620\u5C04",
  "\uD83C\uDFE0 4. 3D Smart Home": "\uD83C\uDFE0 4. 3D \u667A\u6167\u5BB6\u5EAD",
  "\u2699\uFE0F 5. Connection Settings": "\u2699\uFE0F 5. \u8FDE\u63A5\u4E0E\u7F51\u5173\u8BBE\u7F6E",
  "\uD83D\uDD04 Sync Hub Remotes": "\uD83D\uDD04 \u540C\u6B65\u7F51\u5173\u9065\u63A7\u5668",
  "\u2194 Standard Width": "\u2194 \u6807\u51C6\u5BBD\u5EA6",
  "\u2194 Wide Width": "\u2194 \u5BBD\u5C4F\u6A21\u5F0F",
  "1. Registered Remotes": "1. \u5DF2\u6CE8\u518C\u9065\u63A7\u5668",
  "Loading configured remotes...": "\u6B63\u5728\u52A0\u8F7D\u5DF2\u914D\u7F6E\u7684\u9065\u63A7\u5668...",
  "Listening to Dual-Radio Hub...": "\u6B63\u5728\u76D1\u542C\u53CC\u5C04\u9891\u7F51\u5173\u5B9E\u65F6\u4FE1\u53F7...",
  "Remote Faceplate": "\u9065\u63A7\u5668\u9762\u677F",
  "Select a remote on the left": "\u8BF7\u5728\u5DE6\u4FA7\u9009\u62E9\u4E00\u4E2A\u9065\u63A7\u5668",
  "READY": "\u5C31\u7EEA",
  "Click any button, slice, or press physical remote...": "\u70B9\u51FB\u4EFB\u610F\u6309\u952E\u3001\u5206\u6BB5\uFF0C\u6216\u6309\u4E0B\u5B9E\u4F53\u9065\u63A7\u5668...",
  "\uD83D\uDD17 1. Link & Zone Route": "\uD83D\uDD17 1. \u7ED1\u5B9A\u4E0E\u5206\u533A\u8DEF\u7531",
  "\uD83C\uDF9B\uFE0F 2. Gestures & Segments": "\uD83C\uDF9B\uFE0F 2. \u624B\u52BF\u4E0E\u5206\u6BB5",
  "\uD83D\uDDA8\uFE0F 3. Stencil & 1:1 POD": "\uD83D\uDDA8\uFE0F 3. \u8D34\u819C\u4E0E 1:1 \u5370\u5237",
  "\u2190 Back to Plugin Settings": "\u2190 \u8FD4\u56DE\u63D2\u4EF6\u8BBE\u7F6E",
  "MiBoxer 3D Smart Home Showcase": "MiBOXER 3D \u5168\u5C4B\u667A\u80FD\u6570\u5B57\u5B6A\u751F\u6F14\u793A\u5385",
  "Live RF + Virtual Sandbox": "2.4G \u5B9E\u65F6\u5C04\u9891 + \u865A\u62DF\u4EA4\u4E92\u6C99\u76D2",
  "\uD83E\uDDED Guided Remote Builder": "\uD83E\uDDED \u667A\u80FD\u9065\u63A7\u9009\u578B\u5411\u5BFC",
  "\uD83E\uDDE9 Sample Catalog": "\uD83E\uDDE9 \u539F\u5382\u4E0E\u8D34\u819C\u6837\u677F\u5E93",
  "\uD83D\uDD07 Voice Guide: OFF": "\uD83D\uDD07 \u8BED\u97F3\u5BFC\u89C8\uFF1A\u5173",
  "\uD83D\uDD0A Voice Guide: ON": "\uD83D\uDD0A \u8BED\u97F3\u5BFC\u89C8\uFF1A\u5F00",
  "\uD83C\uDF19 Dark": "\uD83C\uDF19 \u6DF1\u8272",
  "\u2600\uFE0F Light": "\u2600\uFE0F \u6D45\u8272",
  "\uD83C\uDFE1 Overview": "\uD83C\uDFE1 \u5168\u5C4B\u603B\u89C8",
  "\uD83D\uDECB\uFE0F Rooms": "\uD83D\uDECB\uFE0F \u5BA4\u5185\u623F\u95F4",
  "\uD83D\uDE97 Garage & Mini": "\uD83D\uDE97 \u8F66\u5E93\u4E0E\u7231\u8F66",
  "\uD83C\uDF3F Garden & Gate": "\uD83C\uDF3F \u5EAD\u9662\u4E0E\u5927\u95E8",
  "\u2600 Day": "\u2600 \u65E5\u95F4\u6A21\u5F0F",
  "\uD83C\uDF05 Sunset": "\uD83C\uDF05 \u65E5\u843D\u6C1B\u56F4",
  "\uD83C\uDF19 Night": "\uD83C\uDF19 \u591C\u95F4\u6A21\u5F0F",
  "\uD83C\uDFB5 Beat Chase": "\uD83C\uDFB5 \u97F3\u4E50\u5F8B\u52A8",
  "Use This Tab Instead": "\u5728\u6B64\u6807\u7B7E\u9875\u63A5\u7BA1\u663E\u793A",
  "3D Smart Home Is Already Open": "3D \u667A\u6167\u5BB6\u5EAD\u5DF2\u5728\u5176\u4ED6\u6807\u7B7E\u9875\u6253\u5F00",
  "Close Duplicate Tab": "\u5173\u95ED\u91CD\u590D\u6807\u7B7E\u9875",
  "\uD83C\uDF9B\uFE0F Try Remote": "\uD83C\uDF9B\uFE0F \u8BD5\u7528\u9065\u63A7",
  "\uD83E\uDDED + Build": "\uD83E\uDDED + \u5B9A\u5236",
  "\uD83D\uDCF1 Phone QR": "\uD83D\uDCF1 \u624B\u673A\u626B\u7801",
  "Ready \u2014 Drag any curved slider or tap any button!": "\u5C31\u7EEA \u2014 \u8BF7\u62D6\u52A8\u4EFB\u610F\u5F27\u5F62\u6ED1\u5757\u6216\u70B9\u51FB\u6309\u952E\uFF01",
  "\u25B6 Demo It": "\u25B6 \u81EA\u52A8\u6F14\u793A",
  "\u2190 Prev": "\u2190 \u4E0A\u4E00\u6761",
  "Next Tip \u2192": "\u4E0B\u4E00\u6761 \u2192",
  "10 Stateful Smart Home Targets": "10 \u4E2A\u5B9E\u65F6\u72B6\u6001\u540C\u6B65\u7684\u5168\u5C4B\u667A\u80FD\u8BBE\u5907",
  "\u21BA Reset House": "\u21BA \u91CD\u7F6E\u5168\u5C4B\u72B6\u6001",
  "Drag to Orbit \u2022 Scroll to Zoom \u2022 Click any 3D Device or Remote Button!": "\u62D6\u52A8\u65CB\u8F6C\u89C6\u89D2 \u2022 \u6EDA\u8F6E\u7F29\u653E \u2022 \u53EF\u76F4\u63A5\u70B9\u51FB 3D \u8BBE\u5907\u6216\u9065\u63A7\u5668\u6309\u952E\uFF01"
};

// Mirror keys into master English exact map automatically
const enExact = {};
Object.keys(zhExact).forEach((k) => { enExact[k] = k; });

const en = {
  _meta: {
    language: "English",
    code: "en",
    direction: "ltr",
    note: "Master English UI strings for Mi-Light / MiBOXER Remote & Panel Studio. Code comments and identifiers remain in English."
  },
  exact: enExact,
  patterns: [],
  fragments: []
};

const zhCN = {
  _meta: {
    language: "\u7B80\u4F53\u4E2D\u6587 (Simplified Chinese)",
    code: "zh-CN",
    direction: "ltr",
    note: "Mainland Mandarin localization using standard Shenzhen smart-home & MiBOXER hardware terminology."
  },
  exact: zhExact,
  patterns: [
    ["^(?:\\uD83E\\uDDED\\s*)?GUIDED PATH\\s+(\\d+)\\s+OF\\s+(\\d+)$", "\uD83E\uDDED \u529F\u80FD\u5BFC\u89C8 \u7B2C $1 / $2 \u6B65"],
    ["^Synced\\s+(\\d+)\\s+remote\\(s\\)\\s+via\\s+([^\\u2014-]+)[\\u2014-]\\s*drag faceplate or click\\s*(.*)$", "\u5DF2\u901A\u8FC7 $2 \u540C\u6B65 $1 \u4E2A\u9065\u63A7\u5668 \u2014 \u53EF\u76F4\u63A5\u64CD\u4F5C\u9762\u677F\u6216\u70B9\u51FB\u201C\uD83C\uDFAF \u5B9E\u4F53\u624B\u6307\u4F4D\u7F6E\u6821\u51C6\u201D\uFF01"],
    ["^\\u21B3\\s*Linked Overlay\\s*(?:\\u2192|->)\\s*(.+)$", "\u21B3 \u5DF2\u7ED1\u5B9A\u5B9A\u5236\u8D34\u819C \u2192 $1"],
    ["^\\u21B3\\s*Stencil for\\s+(.+)$", "\u21B3 \u9002\u914D $1 \u7684\u8D34\u819C"],
    ["^(?:\\uD83D\\uDCE1\\s*)?Base Hardware\\s*\\((\\d+)\\s+Linked Stencils?\\)$", "\uD83D\uDCE1 \u539F\u5382\u786C\u4EF6\uFF08\u5DF2\u5173\u8054 $1 \u6B3E\u8D34\u819C\uFF09"],
    ["^Trigger event:\\s*(.+)$", "\u89E6\u53D1\u4E8B\u4EF6\uFF1A$1"],
    ["^Peel Back\\s+(.+)\\s+\\((\\d+%)\\)$", "\u6380\u5F00 $1 \u8D34\u819C ($2)"],
    ["^Peel Back Stencil\\s*\\((\\d+%)\\)$", "\u6380\u5F00\u8D34\u819C ($1)"],
    ["^Tip\\s+(\\d+)\\s+of\\s+(\\d+)$", "\u6F14\u793A\u63D0\u793A $1 / $2"],
    ["^1\\. Factory Base Remotes \\((\\d+)\\)$", "1. MiBOXER \u539F\u5382\u57FA\u7840\u9065\u63A7\u5668 ($1)"],
    ["^1\\. Base Remotes \\((\\d+)\\)$", "1. \u539F\u5382\u57FA\u7840\u9065\u63A7\u5668 ($1)"],
    ["^(\\d+) stencils?$", "$1 \u6B3E\u8D34\u819C"],
    ["^(\\d+) Linked Stencil Samples?$", "\u5DF2\u5173\u8054 $1 \u6B3E\u5B9A\u5236\u8D34\u819C\u6837\u677F"],
    ["^2\\. Custom Stencil Samples Linked to ([A-Za-z0-9_-]+) \\((\\d+)\\)$", "2. \u9002\u914D $1 \u7684 1:1 \u5B9A\u5236\u9762\u677F\u8D34\u819C\u6837\u677F ($2)"],
    ["^Click a sample card to compare it side-by-side against the factory\\s*([A-Za-z0-9_-]+)\\s*below$", "\u70B9\u51FB\u4EFB\u610F\u6837\u677F\u5361\u7247\uFF0C\u5728\u4E0B\u65B9\u821E\u53F0\u4E0E\u539F\u5382 $1 \u786C\u4EF6\u8FDB\u884C 1:1 \u5E76\u6392\u5BF9\u6BD4"],
    ["^Fits Base: (.+)$", "\u9002\u914D\u539F\u5382\u578B\u53F7\uFF1A$1"],
    ["^\uD83C\uDFED Factory Base \\((.+)\\)$", "\uD83C\uDFED \u4EC5\u770B\u539F\u5382\u786C\u4EF6 ($1)"],
    ["^Factory Base: (.+)$", "\u539F\u5382\u786C\u4EF6\uFF1A$1"],
    ["^Interactive Stencil: (.+)$", "\u4EA4\u4E92\u5F0F\u5B9A\u5236\u8D34\u819C\uFF1A$1"],
    ["^Unskinned Factory Hardware \u2014 (.+)$", "\u672A\u8D34\u819C\u539F\u5382\u786C\u4EF6 \u2014 $1"],
    ["^3\\. Interactive Sample Stage \\((Interactive Test Active|Template Preview)\\) \u2014 (.+)$", "3. \u4EA4\u4E92\u5F0F\u6837\u677F\u6D4B\u8BD5\u821E\u53F0\uFF08$1\uFF09\u2014 $2"],
    ["^Capacitive Panel Facia & Stencil Studio \u2014 (.+)$", "\u7535\u5BB9\u89E6\u63A7\u9762\u677F\u4E0E 1:1 \u8D34\u819C\u8BBE\u8BA1\u5DE5\u574A \u2014 $1"],
    ["^(\\d+) \u00D7 (\\d+) mm Glass Stencil \u2022 Segment sliders into multi-function device pads & standardised room icons$", "$1 \u00D7 $2 mm \u94A2\u5316\u73BB\u7483\u9762\u677F\u8D34\u819C \u2022 \u652F\u6301\u5C06\u6ED1\u5757/\u8272\u73AF\u5206\u6BB5\u4E3A\u591A\u8BBE\u5907\u6309\u952E\u4E0E\u6807\u51C6\u623F\u95F4\u56FE\u6807"],
    ["^3\\. Selected Slot:$", "3. \u5F53\u524D\u9009\u4E2D\u89E6\u63A7\u4F4D\uFF1A"],
    ["^\uD83D\uDCDD Work-In-Progress Drafts \\((\\d+)\\)$", "\uD83D\uDCDD \u8BBE\u8BA1\u8349\u7A3F\u7BB1 ($1)"],
    ["^\uD83D\uDE80 Published Live Web Remotes \\((\\d+)\\)$", "\uD83D\uDE80 \u5DF2\u53D1\u5E03\u7684\u5C40\u57DF\u7F51\u7F51\u9875\u9065\u63A7\u5668 ($1)"],
    ["^\uD83D\uDE80 Published Live Web Remote \u2014 (.+)$", "\uD83D\uDE80 \u5DF2\u53D1\u5E03\u7F51\u9875\u9065\u63A7\u5668 \u2014 $1"],
    ["^Step 3 \u2014 Controls Included \\((\\d+)\\)$", "\u7B2C 3 \u6B65 \u2014 \u5DF2\u5305\u542B\u7684\u53D7\u63A7\u529F\u80FD ($1)"],
    ["^Step 4 \u2014 Tailored Remote Recommendations for \"(.+)\"$", "\u7B2C 4 \u6B65 \u2014 \u201C$1\u201D \u4E13\u5C5E\u9065\u63A7\u5668\u63A8\u8350\u65B9\u6848"],
    ["^\u2705 Synced \\((\\d+)\\)!$", "\u2705 \u5DF2\u540C\u6B65 ($1)\uFF01"],
    ["^\uD83D\uDCA1 Interactive Tour \\((\\d+)\\)$", "\uD83D\uDCA1 \u4EA4\u4E92\u5F0F\u5BFC\u89C8 ($1)"],
    ["^Pop Out Fullscreen 3D \\(:(\\d+)\\) \u2197$", "\u5F39\u51FA\u5168\u5C4F 3D \u6570\u5B57\u5B6A\u751F (:$1) \u2197"],
    ["^(?:\\uD83C\\uDF9B\\uFE0F?\\s*)?1\\. Remotes \\((.*)\\)$", "\uD83C\uDF9B\uFE0F 1. \u9065\u63A7\u5668 ($1)"],
    ["^Switched to (.+)$", "\u5DF2\u5207\u6362\u81F3 $1"],
    ["^Selected \"(.+)\" for (.+)$", "\u5DF2\u4E3A $2 \u9009\u62E9\u201C$1\u201D"],
    ["^Testing \"(.+)\" \u2014 tap buttons, cycle steps, or scrub sliders\\.$", "\u6B63\u5728\u6D4B\u8BD5\u201C$1\u201D \u2014 \u53EF\u70B9\u51FB\u6309\u952E\u3001\u5FAA\u73AF\u6863\u4F4D\u6216\u62D6\u52A8\u6ED1\u5757\u3002"],
    ["^Inspected slot \"(.+)\" on (.+) \u2014 click \"Customise & Save for POD\" to edit & save\\.$", "\u5DF2\u67E5\u770B $2 \u7684\u201C$1\u201D\u952E\u4F4D \u2014 \u70B9\u51FB\u201C\u6DF1\u5EA6\u5B9A\u5236\u5E76\u4FDD\u5B58 (POD)\u201D\u53EF\u7F16\u8F91\u4FDD\u5B58\u3002"]
  ],
  fragments: [
    ["Calibrate Physical Finger Position!", "\u6821\u51C6\u5B9E\u4F53\u624B\u6307\u89E6\u63A7\u4F4D\u7F6E\uFF01"],
    ["Interactive Test Active", "\u5B9E\u65F6\u4EA4\u4E92\u6D4B\u8BD5\u4E2D"],
    ["Template Preview", "\u6A21\u677F\u9759\u6001\u9884\u89C8"],
    ["Sliders & Segments", "\u6ED1\u5757\u4E0E\u5206\u6BB5\u89E6\u63A7"],
    ["Zone Keys", "\u5206\u533A\u6309\u952E"],
    ["Tap / Toggle / Step", "\u70B9\u6309 / \u5F00\u5173 / \u591A\u6863\u5FAA\u73AF"],
    ["Capabilities:", "\u786C\u4EF6\u89E6\u63A7\u80FD\u529B\uFF1A"],
    ["All custom stencils below fit 1:1 over the physical", "\u4E0B\u65B9\u6240\u6709\u5B9A\u5236\u8D34\u819C\u5747 1:1 \u7CBE\u51C6\u8D34\u5408\u5B9E\u4F53"],
    ["hardware shown on the left.", "\u5DE6\u4FA7\u6240\u793A\u7684\u539F\u5382\u786C\u4EF6\u3002"],
    ["Main 8-Zone Remote", "\u4E3B\u63A7 8 \u5206\u533A\u9065\u63A7\u5668"],
    ["8-Zone RGB+CCT Handheld", "8 \u5206\u533A RGB+CCT \u624B\u6301\u9065\u63A7"],
    ["Wall Panel", "\u5899\u9762\u89E6\u63A7\u9762\u677F"],
    ["Smart Panel (White)", "\u667A\u80FD\u89E6\u63A7\u9762\u677F\uFF08\u767D\u8272\uFF09"],
    ["Smart Panel (Black)", "\u667A\u80FD\u89E6\u63A7\u9762\u677F\uFF08\u9ED1\u8272\uFF09"],
    ["Panel (White)", "\u89E6\u63A7\u9762\u677F\uFF08\u767D\u8272\uFF09"],
    ["Panel (Black)", "\u89E6\u63A7\u9762\u677F\uFF08\u9ED1\u8272\uFF09"],
    ["4-Bar Panel", "\u56DB\u8054\u6761\u5F62\u9762\u677F"],
    ["US Panel (RGB+CCT)", "\u7F8E\u89C4\u9762\u677F (RGB+CCT)"],
    ["US Panel (CCT)", "\u7F8E\u89C4\u9762\u677F (\u8272\u6E29)"],
    ["US Panel (Dimmer)", "\u7F8E\u89C4\u9762\u677F (\u8C03\u5149)"],
    ["Italian Panel", "\u610F\u89C4\u4E09\u6A21\u5757\u9762\u677F"],
    ["(White/Lime)", "\uFF08\u767D/\u9752\u67E0\u8272\uFF09"],
    ["(White)", "\uFF08\u767D\u8272\uFF09"],
    ["(Black)", "\uFF08\u9ED1\u8272\uFF09"],
    ["Matte Black", "\u54D1\u5149\u9ED1"],
    ["RGB+CCT LED Knob", "RGB+CCT \u667A\u80FD\u65CB\u94AE\u9762\u677F"],
    ["6-Zone+Scenes", "6\u5206\u533A+\u573A\u666F\u9065\u63A7\u5668"],
    ["1:1 Scale", "1:1 \u771F\u5B9E\u6BD4\u4F8B"],
    ["[Showcase]", "[\u793A\u8303]"],
    ["[Sample]", "[\u6837\u677F]"],
    ["[Virtual]", "[\u865A\u62DF]"],
    ["Whole-Home Smart Dial", "\u5168\u5C4B\u667A\u80FD\u65CB\u94AE"],
    ["Accessible Care & Easy-Living Dial", "\u9002\u8001\u5316\u65E0\u969C\u788D\u5927\u56FE\u6807\u65CB\u94AE"],
    ["Dual-Petal Sunflower Whole-Home Ring", "\u5411\u65E5\u8475\u53CC\u5C42\u82B1\u74E3\u5168\u5C4B\u63A7\u5236\u73AF"],
    ["Z1 Living Curtains", "Z1 \u5BA2\u5385\u7535\u52A8\u7A97\u5E18"],
    ["Z2 Study Blinds & Window", "Z2 \u4E66\u623F\u767E\u53F6\u5E18\u4E0E\u7A97\u6237"],
    ["Z3 Bedroom Split AC", "Z3 \u5367\u5BA4\u5206\u4F53\u7A7A\u8C03"],
    ["Z4 Lounge Ceiling Fan", "Z4 \u5BA2\u5385\u540A\u6247"],
    ["Z5 Hall Hydronic Radiator", "Z5 \u95E8\u5385\u6696\u6C14\u7247"],
    ["Z6 Garage Sectional Door", "Z6 \u8F66\u5E93\u5377\u5E18\u95E8"],
    ["Z7 Front Sliding Gate", "Z7 \u5EAD\u9662\u5E73\u79FB\u5927\u95E8"],
    ["Z8 Garden Lawn Sprinklers", "Z8 \u82B1\u56ED\u8349\u576A\u55B7\u704C"],
    ["Driveway Bollard Lights", "\u8F66\u9053\u5EAD\u9662\u67F1\u706F"],
    ["Zone ", "\u5206\u533A "]
  ]
};

const readmeLines = [
  "# National Language Support (NLS) / Localization Guide",
  "",
  "This directory contains standalone UI translation dictionaries for the **Mi-Light / MiBOXER Remote & Panel Studio** ecosystem:",
  "",
  "- `en.json` - Default English UI strings",
  "- `zh-CN.json` - Simplified Chinese (\u7B80\u4F53\u4E2D\u6587) UI strings",
  "",
  "## Architecture & Best Practices",
  "1. **Code stays 100% in English:** All JavaScript/Python/C++ source code, comments, and internal identifiers remain in English.",
  "2. **Translator-friendly JSON:** Translators only need to edit `locales/<lang>.json` (no JavaScript changes required):",
  "   - `\"exact\"`: Exact full-string UI translations (variation-selector & whitespace tolerant).",
  "   - `\"patterns\"`: Dynamic string templates using regular-expression capture groups (`$1`, `$2`) for counts, dimensions, and model IDs.",
  "   - `\"fragments\"`: Reusable hardware capability, room, and model descriptor terms.",
  "3. **Upstream Source of Truth:** Maintained in `esp8266_milight_hub/locales/` and synced into `ha-milight-remote-studio` and `homebridge-milight-remote` via `node locales/sync_locales.mjs`.",
  "",
  "## Adding or Updating Translations",
  "Edit `en.json` or `zh-CN.json` in `esp8266_milight_hub/locales/`, then run:",
  "",
  "    node locales/sync_locales.mjs",
  ""
].join("\n");

const enPath = path.join(__dirname, 'en.json');
const zhPath = path.join(__dirname, 'zh-CN.json');
const rdPath = path.join(__dirname, 'README.md');

if (!fs.existsSync(enPath) || process.argv.includes('--init')) {
  fs.writeFileSync(enPath, JSON.stringify(en, null, 2) + '\n', 'utf8');
}
if (!fs.existsSync(zhPath) || process.argv.includes('--init')) {
  fs.writeFileSync(zhPath, JSON.stringify(zhCN, null, 2) + '\n', 'utf8');
}
if (!fs.existsSync(rdPath) || process.argv.includes('--init')) {
  fs.writeFileSync(rdPath, readmeLines, 'utf8');
}

const liveEn = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const liveZh = JSON.parse(fs.readFileSync(zhPath, 'utf8'));
const liveRd = fs.readFileSync(rdPath, 'utf8');

const targetLocaleDirs = [
  path.join(haRoot, 'custom_components', 'milight_remote_studio', 'locales'),
  path.join(hbRoot, 'locales')
];
for (const dir of targetLocaleDirs) {
  if (fs.existsSync(path.dirname(dir))) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'en.json'), JSON.stringify(liveEn, null, 2) + '\n', 'utf8');
    fs.writeFileSync(path.join(dir, 'zh-CN.json'), JSON.stringify(liveZh, null, 2) + '\n', 'utf8');
    fs.writeFileSync(path.join(dir, 'README.md'), liveRd, 'utf8');
    console.log('[OK] Synced locales/ ->', dir);
  }
}

const payload = {
  en: { meta: liveEn._meta, exact: liveEn.exact || {}, patterns: liveEn.patterns || [], fragments: liveEn.fragments || [] },
  'zh-CN': { meta: liveZh._meta, exact: liveZh.exact || {}, patterns: liveZh.patterns || [], fragments: liveZh.fragments || [] }
};

function mlrsRuntimeInit(root, DICTS) {
  if (root.MLRS_I18N && root.MLRS_I18N.__v === 2) return;

  const normKey = (s) => String(s || '').replace(/\uFE0F/g, '').replace(/\s+/g, ' ').trim();
  const NORM_EXACT = {};
  const COMPILED_PATTERNS = {};

  Object.keys(DICTS).forEach((code) => {
    const map = {};
    const ex = DICTS[code].exact || {};
    Object.keys(ex).forEach((k) => { map[normKey(k)] = ex[k]; });
    NORM_EXACT[code] = map;
    COMPILED_PATTERNS[code] = (DICTS[code].patterns || []).map(([rx, rep]) => [new RegExp(rx), rep]);
  });

  const STORAGE_KEY = 'mlrs_ui_lang_v1';
  const origTextMap = new WeakMap();
  const origAttrMap = new WeakMap();
  const observedRoots = new WeakSet();
  let currentLang = 'en';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && DICTS[saved]) currentLang = saved;
  } catch (_e) {}

  function translateFragments(str, dict) {
    let out = str;
    const frags = dict.fragments || [];
    for (let i = 0; i < frags.length; i++) {
      const [src, dst] = frags[i];
      if (out.includes(src)) out = out.split(src).join(dst);
    }
    return out;
  }

  function translateString(raw, lang) {
    if (!raw || lang === 'en' || !DICTS[lang]) return raw;
    const dict = DICTS[lang];
    const lead = (raw.match(/^\s*/) || [''])[0];
    const trail = (raw.match(/\s*$/) || [''])[0];
    const core = raw.slice(lead.length, raw.length - trail.length);
    if (!core) return raw;

    if (dict.exact && Object.prototype.hasOwnProperty.call(dict.exact, core)) {
      return lead + dict.exact[core] + trail;
    }
    const nk = normKey(core);
    if (NORM_EXACT[lang] && Object.prototype.hasOwnProperty.call(NORM_EXACT[lang], nk)) {
      return lead + NORM_EXACT[lang][nk] + trail;
    }
    const pats = COMPILED_PATTERNS[lang] || [];
    for (let i = 0; i < pats.length; i++) {
      const [rx, rep] = pats[i];
      if (rx.test(core)) {
        const replaced = core.replace(rx, rep);
        return lead + translateFragments(replaced, dict) + trail;
      }
    }
    const fragOut = translateFragments(core, dict);
    return fragOut !== core ? (lead + fragOut + trail) : raw;
  }

  let applying = false;
  function processRoot(rootNode) {
    if (!rootNode) return;
    applying = true;
    try {
      const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT, null);
      let n;
      while ((n = walker.nextNode())) {
        const p = n.parentElement;
        if (!p) continue;
        const tag = p.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CODE' || tag === 'PRE' || tag === 'TEXTAREA') continue;
        if (p.closest && (p.closest('[data-mlrs-no-i18n="1"]') || p.closest('svg'))) continue;

        const curVal = n.nodeValue || '';
        if (!curVal.trim()) continue;

        if (!origTextMap.has(n)) {
          origTextMap.set(n, curVal);
        } else if (currentLang !== 'en') {
          const prevOrig = origTextMap.get(n);
          const expected = translateString(prevOrig, currentLang);
          if (curVal !== expected && curVal !== prevOrig) {
            origTextMap.set(n, curVal);
          }
        } else {
          origTextMap.set(n, curVal);
        }

        const base = origTextMap.get(n);
        const target = currentLang === 'en' ? base : translateString(base, currentLang);
        if (n.nodeValue !== target) n.nodeValue = target;
      }

      if (rootNode.querySelectorAll) {
        rootNode.querySelectorAll('[title],[placeholder]').forEach((el) => {
          if (el.closest && el.closest('[data-mlrs-no-i18n="1"]')) return;
          let rec = origAttrMap.get(el);
          if (!rec) { rec = {}; origAttrMap.set(el, rec); }
          ['title', 'placeholder'].forEach((attr) => {
            if (!el.hasAttribute(attr)) return;
            const v = el.getAttribute(attr) || '';
            if (!rec[attr]) rec[attr] = v;
            const nextV = currentLang === 'en' ? rec[attr] : translateString(rec[attr], currentLang);
            if (v !== nextV) el.setAttribute(attr, nextV);
          });
        });
        mountSwitchersIn(rootNode);
        rootNode.querySelectorAll('*').forEach((el) => {
          if (el.shadowRoot) observeTarget(el.shadowRoot);
        });
      }
    } finally {
      applying = false;
    }
  }

  function createSwitcherEl() {
    const wrap = document.createElement('span');
    wrap.setAttribute('data-mlrs-lang-sw', '1');
    wrap.setAttribute('data-mlrs-no-i18n', '1');
    wrap.style.cssText = 'display:inline-flex;align-items:center;border:1px solid rgba(2,132,199,0.45);border-radius:999px;overflow:hidden;background:rgba(2,132,199,0.08);font-size:11.5px;font-weight:800;line-height:1;flex-shrink:0;vertical-align:middle;';
    const mkBtn = (code, label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-lang-code', code);
      const active = currentLang === code;
      b.style.cssText = 'border:none;cursor:pointer;padding:5px 9px;font-size:11px;font-weight:800;transition:all 0.15s;' +
        (active ? 'background:#0284c7;color:#ffffff;' : 'background:transparent;color:inherit;opacity:0.82;');
      b.textContent = label;
      b.onclick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        setLanguage(code);
      };
      return b;
    };
    wrap.appendChild(mkBtn('en', '\uD83C\uDF10 EN'));
    wrap.appendChild(mkBtn('zh-CN', '\u7B80\u4F53\u4E2D\u6587'));
    return wrap;
  }

  function refreshAllSwitcherButtons(rootNode) {
    if (!rootNode || !rootNode.querySelectorAll) return;
    rootNode.querySelectorAll('[data-mlrs-lang-sw="1"] [data-lang-code]').forEach((b) => {
      const active = b.getAttribute('data-lang-code') === currentLang;
      b.style.background = active ? '#0284c7' : 'transparent';
      b.style.color = active ? '#ffffff' : 'inherit';
      b.style.opacity = active ? '1' : '0.82';
    });
  }

  function mountSwitchersIn(rootNode) {
    if (!rootNode || !rootNode.querySelectorAll) return;
    rootNode.querySelectorAll('.hdr .actions').forEach((act) => {
      if (!act.querySelector('[data-mlrs-lang-sw="1"]')) act.insertBefore(createSwitcherEl(), act.firstChild);
    });
    rootNode.querySelectorAll('.mlrs-topbar').forEach((tb) => {
      if (!tb.querySelector('[data-mlrs-lang-sw="1"]')) {
        const closeBtn = tb.querySelector('button:last-of-type');
        if (closeBtn && closeBtn.parentElement === tb) {
          const rightGrp = document.createElement('div');
          rightGrp.style.cssText = 'display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;';
          tb.insertBefore(rightGrp, closeBtn);
          rightGrp.appendChild(createSwitcherEl());
          rightGrp.appendChild(closeBtn);
        } else {
          tb.appendChild(createSwitcherEl());
        }
      }
    });
    rootNode.querySelectorAll('.nav-bar > div:last-child, header.top-bar .top-right').forEach((bar) => {
      if (!bar.querySelector('[data-mlrs-lang-sw="1"]')) bar.insertBefore(createSwitcherEl(), bar.firstChild);
    });
    refreshAllSwitcherButtons(rootNode);
  }

  const allRoots = new Set();
  let scheduled = false;
  function scheduleSweep() {
    if (scheduled) return;
    scheduled = true;
    Promise.resolve().then(() => {
      scheduled = false;
      allRoots.forEach((r) => processRoot(r));
    });
  }

  function observeTarget(target) {
    if (!target || observedRoots.has(target)) return;
    observedRoots.add(target);
    allRoots.add(target);
    const obs = new MutationObserver(() => {
      if (!applying) scheduleSweep();
    });
    obs.observe(target, { childList: true, subtree: true, characterData: true });
    processRoot(target);
  }

  function setLanguage(lang) {
    if (!DICTS[lang]) lang = 'en';
    currentLang = lang;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (_e) {}
    allRoots.forEach((r) => {
      refreshAllSwitcherButtons(r);
      processRoot(r);
    });
    try { window.dispatchEvent(new CustomEvent('mlrs-lang-changed', { detail: { lang } })); } catch (_e) {}
  }

  function boot() {
    if (document.body) observeTarget(document.body);
    document.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot) observeTarget(el.shadowRoot);
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (ev) => {
      if (ev.key === STORAGE_KEY && ev.newValue && DICTS[ev.newValue] && ev.newValue !== currentLang) {
        setLanguage(ev.newValue);
      }
    });
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      setTimeout(boot, 0);
    }
    setInterval(() => {
      if (document.body && !observedRoots.has(document.body)) observeTarget(document.body);
      document.querySelectorAll('milight-remote-studio-panel').forEach((el) => {
        if (el.shadowRoot && !observedRoots.has(el.shadowRoot)) observeTarget(el.shadowRoot);
      });
    }, 600);
  }

  root.MLRS_I18N = {
    __v: 2,
    t: (str, lang) => translateString(String(str || ''), lang || currentLang),
    getLanguage: () => currentLang,
    setLanguage,
    observeTarget,
    dictionaries: DICTS
  };
}

const runtimeBlock = [
  '// [MLRS_NLS_I18N_START]',
  ';(' + mlrsRuntimeInit.toString() + ')(typeof window !== "undefined" ? window : globalThis, ' + JSON.stringify(payload) + ');',
  '// [MLRS_NLS_I18N_END]'
].join('\n');

const studioFiles = [
  path.join(hubRoot, 'remote_studio.js'),
  path.join(haRoot, 'custom_components', 'milight_remote_studio', 'frontend', 'remote_studio.js'),
  path.join(hbRoot, 'homebridge-ui', 'public', 'remote_studio.js'),
  path.join(hbRoot, 'smart-twin', 'remote_studio.js')
];

const markerRx = /\/\/ \[MLRS_NLS_I18N_START\][\s\S]*?\/\/ \[MLRS_NLS_I18N_END\]\r?\n?/;
for (const sf of studioFiles) {
  if (!fs.existsSync(sf)) continue;
  let src = fs.readFileSync(sf, 'utf8');
  if (markerRx.test(src)) {
    src = src.replace(markerRx, runtimeBlock + '\n');
  } else {
    src = runtimeBlock + '\n' + src;
  }
  fs.writeFileSync(sf, src, 'utf8');
  console.log('[OK] Embedded MLRS_I18N v2 ->', sf);
}

const haFrontend = path.join(haRoot, 'custom_components', 'milight_remote_studio', 'frontend');
if (fs.existsSync(haFrontend)) {
  const pCat = fs.readFileSync(path.join(haFrontend, 'miboxer_catalog.js'), 'utf8');
  const pStu = fs.readFileSync(path.join(haFrontend, 'remote_studio.js'), 'utf8');
  const pCor = fs.readFileSync(path.join(haFrontend, 'panel_core.js'), 'utf8');
  const panelOut = path.join(haFrontend, 'panel.js');
  fs.writeFileSync(panelOut, pCat + '\n' + pStu + '\n' + pCor, 'utf8');
  console.log('[OK] Rebuilt HA bundle ->', panelOut);
}

const packPy = path.join(hubRoot, 'tools', 'pack_studio_assets.py');
if (fs.existsSync(packPy)) {
  for (const pyCmd of ['python', 'python3', 'py']) {
    try {
      execFileSync(pyCmd, [packPy], { cwd: hubRoot, stdio: 'inherit' });
      break;
    } catch (_e) {}
  }
}