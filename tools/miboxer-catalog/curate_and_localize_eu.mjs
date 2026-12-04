import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = 'C:\\Users\\Paul\\Dev\\smart-spaces-suite\\esp8266_milight_hub';
const requireFromWeb2 = createRequire(path.join(ROOT, 'web2', 'package.json'));
const sharp = requireFromWeb2('sharp');

const CAT_DIR = path.join(ROOT, 'tools', 'miboxer-catalog');
const OLD_IMG_DIR = path.join(CAT_DIR, 'images');
const REAL_IMG_DIR = path.join(CAT_DIR, 'images_eu_real');
const FULL_JSON = path.join(CAT_DIR, 'miboxer_eu_24ghz_catalog.json');
const OUT_THUMBS = path.join(ROOT, 'web2', 'components', 'light', 'offline-catalog-thumbs.ts');

fs.mkdirSync(REAL_IMG_DIR, { recursive: true });

function decodeEntities(str) {
  return String(str || '')
    .replace(/&#0*38;|&amp;/gi, '&')
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;/gi, '-')
    .replace(/&#215;|&times;/gi, '×')
    .replace(/&#0*39;|&rsquo;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function curlDownload(url, destPath) {
  try {
    const buf = execFileSync('curl.exe', [
      '-sS', '-L', '--max-time', '20',
      '-A', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      url,
    ], { maxBuffer: 20 * 1024 * 1024 });
    if (buf && buf.length > 800) {
      fs.writeFileSync(destPath, buf);
      return true;
    }
  } catch {}
  return false;
}

// 1. Items to remove from Fixture Catalog (Remotes, Wall Panels, Gateways/Hubs)
// Optional: add 'TRI-K1', 'TRI-K1WR', 'TRI-K1ZR', 'ESR2-B', 'ESR2-W', 'ESW2-B', 'ESW2-W', 'ESZ2-B', 'ESZ2-W' here if you also want wall-plate switches removed
const REMOVE_SKUS = new Set([
  'C2-B', 'C2-W',       // Handheld plug remotes
  'WL-BOX1', 'WL-BOX2', // 2.4GHz Gateways (redundant with ESP32 hub)
  'RP1',                // Signal repeater (infrastructure, not zone luminaire)
  'P0-B', 'P0-W', 'P1', 'P2', 'P3', // Wall touch/rotary panels (covered by Remote/Panel Studio)
]);

const REMOVE_TITLE_RE = /\b(?:handheld\s*remote|remote\s*\(for|gateway|rotating\s*cct\s*control\s*panel|panel\s*controller)\b/i;

// 2. Bilingual EN -> zh-CN technical terminology translator so every product title & spec renders naturally in Mandarin
function translateProductTitleToZh(cleanName, sku) {
  let zh = decodeEntities(cleanName);
  const replacements = [
    [/RGB\+CCT/gi, 'RGB+CCT 全彩双色温'],
    [/Dual White|Color Temperature/gi, '双色温 (CCT)'],
    [/Single Color/gi, '单色调光'],
    [/Waterproof/gi, '防水型'],
    [/Deep Anti-glare/gi, '深防眩'],
    [/Anti-glare/gi, '防眩光'],
    [/Square LED Downlight/gi, '方形 LED 筒灯'],
    [/LED Downlight|Downlight/gi, 'LED 筒灯'],
    [/Ceiling Spotlight/gi, '吸顶射灯'],
    [/Track Spotlight/gi, '轨道射灯'],
    [/LED Spotlight|Spotlight/gi, 'LED 射灯'],
    [/Candle Light|Candle Lamp/gi, 'LED 蜡烛灯'],
    [/LED Light Bulb|LED Bulb|Light Bulb/gi, 'LED 球泡灯'],
    [/Smart LED Garden Light|LED Garden Light|Garden Light/gi, '智能 LED 庭院插地灯'],
    [/LED Floodlight|Floodlight/gi, 'LED 投光灯/泛光灯'],
    [/LED Wall Washer Light|Wall Washer/gi, 'LED 洗墙灯'],
    [/Linear Light/gi, 'LED 线条灯'],
    [/Stair Light Controller|Stair Light/gi, '智能楼梯灯控制器'],
    [/5 in 1 LED Controller|5-in-1 LED Controller/gi, '五合一 LED 控制器'],
    [/2 in 1 LED Controller|2-in-1 LED Controller/gi, '二合一双色温控制器'],
    [/SPI LED Controller|Pixel LED Controller/gi, 'SPI 幻彩像素灯带控制器'],
    [/LED Strip Controller|LED Controller/gi, 'LED 灯带控制器'],
    [/Panel Light Driver/gi, '面板灯驱动电源'],
    [/Single-wire Triac Dimmer/gi, '单火线可控硅调光器'],
    [/Rotating Triac [Dd]immer/gi, '旋钮式可控硅调光面板'],
    [/AC Triac [Dd]immer|Triac [Dd]immer/gi, '交流可控硅调光器'],
    [/2 GANG Smart Switch/gi, '双路智能墙壁开关'],
    [/Smart Switch/gi, '智能通断器/开关'],
    [/Smart Plug/gi, '智能插座'],
    [/Human Presence Sensor/gi, '毫米波人体存在传感器'],
    [/PIR Motion Sensor|PIR Sensor/gi, '红外人体移动传感器'],
    [/\(Black\)/gi, '（黑色）'],
    [/\(White\)/gi, '（白色）'],
  ];
  for (const [re, rep] of replacements) {
    zh = zh.replace(re, rep);
  }
  return zh.replace(/\s+/g, ' ').trim();
}

const db = JSON.parse(fs.readFileSync(FULL_JSON, 'utf8'));
const rawItems = db.items || [];
const curated = [];
const prunedLog = [];

for (const it of rawItems) {
  it.sku = decodeEntities(it.sku).toUpperCase();
  it.title = decodeEntities(it.title);
  it.cleanName = decodeEntities(it.cleanName);

  if (REMOVE_SKUS.has(it.sku) || REMOVE_TITLE_RE.test(it.cleanName)) {
    prunedLog.push(`${it.sku} (${it.cleanName})`);
    continue;
  }

  // Fix false-positive SPI+DDP tag: ONLY true addressable IC/pixel controllers (ER5, E2-*, E3-*, SPI*, BS64) get spi_ddp
  const isTrueSpi = /^(?:ER5|E2-|E3-|SPI|BS64)/i.test(it.sku) || /\b(?:spi|pixel|addressable)\b/i.test(it.cleanName);
  it.capabilities = (it.capabilities || []).filter((c) => c !== 'spi_ddp');
  if (isTrueSpi) {
    it.capabilities.unshift('spi_ddp');
    it.subCategory = 'SPI / Pixel (DDP)';
  }

  // Fix FUT109: attach high-res candle bulb image (from original local scrape or verified distributor CDN) + full factory datasheet specs
  if (it.sku === 'FUT109') {
    const dest109 = path.join(REAL_IMG_DIR, 'fut109.webp');
    // Check original 114-item scrape folder first (where image_63c126.png showed crisp FUT109 candle bulb!)
    let copiedFromSeed = false;
    if (fs.existsSync(OLD_IMG_DIR)) {
      const seedMatch = fs.readdirSync(OLD_IMG_DIR).find((f) => /fut109/i.test(f));
      if (seedMatch) {
        const buf = await sharp(path.join(OLD_IMG_DIR, seedMatch))
          .resize(400, 400, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
          .webp({ quality: 88 })
          .toBuffer();
        fs.writeFileSync(dest109, buf);
        copiedFromSeed = true;
        console.log(`Restored crisp FUT109 candle image from local seed: ${seedMatch}`);
      }
    }
    if (!copiedFromSeed) {
      const tmpImg = path.join(REAL_IMG_DIR, 'fut109_dl.jpg');
      if (
        curlDownload('https://www.superlightingled.com/images/Mi-light/fut109-1.jpg', tmpImg) ||
        curlDownload('https://stair-lighting.com/images/MI-LIGHT/Miboxer-Photos/LED-Bulbs/FUT109/00.png', tmpImg)
      ) {
        const buf = await sharp(tmpImg)
          .resize(400, 400, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
          .webp({ quality: 88 })
          .toBuffer();
        fs.writeFileSync(dest109, buf);
        fs.unlinkSync(tmpImg);
        console.log('Downloaded & converted crisp FUT109 candle image from CDN');
      }
    }

    it.cleanName = '4W E14 Dual White LED Candle Light (2.4GHz)';
    it.subCategory = 'Candle Bulbs';
    it.imageUrl = 'https://www.superlightingled.com/images/Mi-light/fut109-1.jpg';
    it.localImage = 'tools/miboxer-catalog/images_eu_real/fut109.webp';
    it.capabilities = ['cct'];
    it.specs = {
      'Model No': 'FUT109',
      'Input Voltage': 'AC100~240V 50/60Hz',
      'Power': '4W',
      'Base Type': 'E14',
      'Color Temperature': '2700K~6500K (Dual White)',
      'Luminous Flux': '400LM',
      'Luminous Efficiency': '100LM/W',
      'CRI': '>80Ra',
      'Beam Angle': '180°',
      'PF': '>0.5',
      'Protocol': '2.4GHz RF',
      'Control Distance': '30m',
      'Size': 'Φ37.5 × 110mm',
      'Working Temperature': '-10°C ~ 40°C',
    };
    it.keySpecs = {
      power: '4W',
      voltage: 'AC100~240V',
      flux: '400LM',
      cct: '2700K~6500K',
      ipRate: 'E14',
      controlDistance: '30m',
    };
    it.features = [
      '2.4GHz RF wireless dimming & tunable white (2700K–6500K)',
      'Auto-transmitting signal relay to extend control beyond 30m',
      'Compatible with FUT007, B2, T2, K1 & ESP32 MiLight Hub',
      'High-transmittance PC diffuser with aluminum heat sink',
    ];
  }

  // Decode HTML entities across all specs & features
  const cleanedSpecs = {};
  for (const [k, v] of Object.entries(it.specs || {})) {
    cleanedSpecs[decodeEntities(k)] = decodeEntities(v);
  }
  it.specs = cleanedSpecs;
  it.features = (it.features || []).map(decodeEntities);
  it.cleanNameZh = translateProductTitleToZh(it.cleanName, it.sku);

  curated.push(it);
}

curated.sort((a, b) => a.category.localeCompare(b.category) || a.sku.localeCompare(b.sku));
db.count = curated.length;
db.items = curated;
fs.writeFileSync(FULL_JSON, JSON.stringify(db, null, 2) + '\n', 'utf8');

// Pack crisp 76x76 WebP thumbnails (use 96x96 for FUT109/FUT108/FUT105 bulbs so offline & fallback renders look razor-sharp)
const uiCatalog = [];
let webpBytes = 0;

for (const item of curated) {
  let thumb = '';
  const diskImg = item.localImage ? path.join(ROOT, item.localImage.replace(/\//g, path.sep)) : '';
  if (diskImg && fs.existsSync(diskImg)) {
    try {
      const dim = /^FUT10[589]$/i.test(item.sku) ? 112 : 72;
      const qual = /^FUT10[589]$/i.test(item.sku) ? 62 : 44;
      const buf = await sharp(diskImg)
        .resize(dim, dim, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
        .webp({ quality: qual, effort: 6 })
        .toBuffer();
      webpBytes += buf.length;
      thumb = 'data:image/webp;base64,' + buf.toString('base64');
    } catch {}
  }

  const compactSpecs = {};
  for (const [k, v] of Object.entries(item.specs || {}).slice(0, 14)) compactSpecs[k] = v;

  // For FUT109, prefer the crisp verified embedded WebP directly if external host blocks hotlinking
  const primaryImgUrl = item.sku === 'FUT109' && thumb ? thumb : item.imageUrl;

  uiCatalog.push({
    id: `${item.sku.toLowerCase()}-${uiCatalog.length}`,
    sku: item.sku,
    ean: item.ean || '',
    cleanName: item.cleanName,
    cleanNameZh: item.cleanNameZh || item.cleanName,
    title: item.title,
    category: item.category,
    subCategory: item.subCategory || '',
    productUrl: item.productUrl,
    manualPdfUrl: item.manualPdfUrl || '',
    imageUrl: primaryImgUrl,
    thumb,
    protocolLabel: item.protocolLabel,
    capabilities: item.capabilities,
    compatibleRemotes: [],
    keySpecs: item.keySpecs,
    specs: compactSpecs,
    features: (item.features || []).slice(0, 6),
  });
}

const tsModule =
  '// Auto-generated Bilingual (EN / zh-CN) 2.4GHz MiBoxer Fixture, Controller & Sensor Catalog\n' +
  'export interface EnrichedCatalogFixture {\n' +
  '  id: string;\n  sku: string;\n  ean?: string;\n  cleanName: string;\n  cleanNameZh?: string;\n  title: string;\n  category: string;\n  subCategory?: string;\n' +
  '  productUrl: string;\n  manualPdfUrl: string;\n  imageUrl: string;\n  thumb: string;\n' +
  '  protocolLabel: string;\n  capabilities: string[];\n  compatibleRemotes: string[];\n' +
  '  keySpecs: Record<string, string>;\n  specs: Record<string, string>;\n  features: string[];\n' +
  '}\n\n' +
  'export const ENRICHED_24GHZ_CATALOG: EnrichedCatalogFixture[] = ' + JSON.stringify(uiCatalog) + ';\n';

fs.writeFileSync(OUT_THUMBS, tsModule, 'utf8');

console.log(`Pruned ${prunedLog.length} remotes/panels/gateways:`);
prunedLog.forEach((p) => console.log('  - ' + p));
console.log(`Final curated 2.4GHz catalog: ${curated.length} products (${Math.round(webpBytes / 1024)} KB offline WebP).`);