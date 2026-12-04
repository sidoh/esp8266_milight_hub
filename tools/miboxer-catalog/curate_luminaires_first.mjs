import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = 'C:\\Users\\Paul\\Dev\\smart-spaces-suite\\esp8266_milight_hub';
const requireFromWeb2 = createRequire(path.join(ROOT, 'web2', 'package.json'));
const sharp = requireFromWeb2('sharp');

const FULL_JSON = path.join(ROOT, 'tools', 'miboxer-catalog', 'miboxer_eu_24ghz_catalog.json');
const OUT_THUMBS = path.join(ROOT, 'web2', 'components', 'light', 'offline-catalog-thumbs.ts');
const FUT109_LOCAL = path.join(
  ROOT, 'web2', 'public', 'miboxer-catalog', 'images',
  'household-lighting__b-fut109-b-br-4w-dual-white-candle-light.jpg'
);

function cleanStr(s) {
  return String(s || '')
    .replace(/&#0*38;|&amp;/gi, '&')
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;/gi, '-')
    .replace(/&#215;|&times;/gi, '×')
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Explicitly prune every X'd-out wall switch, rotary wall dimmer, wall panel, remote & gateway
const PRUNE_SKUS = new Set([
  'C2-B', 'C2-W',
  'ESR2-B', 'ESR2-W', 'ESW2-B', 'ESW2-W', 'ESZ2-B', 'ESZ2-W',
  'TRI-K1', 'TRI-K1WR', 'TRI-K1ZR', 'TRI-K2', 'TRI-K2ZR',
  'P0-B', 'P0-W', 'P1', 'P2', 'P3',
  'WL-BOX1', 'WL-BOX2', 'RP1',
]);

const PRUNE_RE = /\b(?:remote|gateway|2\s*gang\s*smart\s*switch|rotating\s*triac|single-wire\s*triac|control\s*panel|panel\s*controller|who\s*turned\s*off)\b/i;

// Luminaires-first priority order so "All Lights" ALWAYS opens on Bulbs, Candles & Downlights first!
const CATEGORY_RANK = {
  'Interior Lighting': 1,
  'Outdoor Lighting': 2,
  'Stair Lighting': 3,
  'LED Controllers': 4,
  '230V Solutions': 5,
  'Sensors & RF Bridges': 6,
};

// Within Interior Lighting, show Bulbs & Candle Bulbs (FUT012..FUT109) before Downlights
function itemRank(it) {
  const catRank = CATEGORY_RANK[it.category] ?? 99;
  const sub = `${it.sku} ${it.cleanName}`.toLowerCase();
  let subRank = 5;
  if (/\bbulb|candle\b|^fut01|^fut10[589]|^fut11[01]/.test(sub)) subRank = 1;
  else if (/\bspotlight|gu10|mr16\b|^fut10[3467]|^sl4/.test(sub)) subRank = 2;
  else if (/\bdownlight\b|^fut0[678]/.test(sub)) subRank = 3;
  return catRank * 10 + subRank;
}

function toMandarinName(en) {
  let zh = cleanStr(en);
  const map = [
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
    [/LED Candle Light|Candle Light/gi, 'LED 蜡烛灯'],
    [/LED Light Bulb|LED Bulb|Light Bulb/gi, 'LED 球泡灯'],
    [/Smart LED Garden Light|LED Garden Light|Garden Light/gi, '智能 LED 庭院插地灯'],
    [/LED Floodlight|Floodlight/gi, 'LED 投光灯'],
    [/LED Wall Washer Light|Wall Washer/gi, 'LED 洗墙灯'],
    [/Stair Light/gi, '智能楼梯灯控制器'],
    [/5 in 1 LED Controller|5-in-1 LED Controller/gi, '五合一 LED 控制器'],
    [/2 in 1 LED Controller|2-in-1 LED Controller/gi, '二合一双色温控制器'],
    [/SPI LED Controller|Pixel LED Controller/gi, 'SPI 幻彩像素控制器'],
    [/LED Strip Controller|LED Controller/gi, 'LED 灯带控制器'],
    [/AC Triac [Dd]immer|Triac [Dd]immer/gi, '交流可控硅调光模块'],
    [/Smart Switch/gi, '智能通断模块'],
    [/Smart Plug/gi, '智能插座'],
    [/Human Presence Sensor/gi, '毫米波人体存在传感器'],
    [/PIR Motion Sensor|PIR Sensor/gi, '红外移动传感器'],
  ];
  for (const [re, rep] of map) zh = zh.replace(re, rep);
  return zh.trim();
}

let fut109DataUri = '';
if (fs.existsSync(FUT109_LOCAL)) {
  const buf109 = await sharp(FUT109_LOCAL)
    .resize(180, 180, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
    .webp({ quality: 78, effort: 6 })
    .toBuffer();
  fut109DataUri = 'data:image/webp;base64,' + buf109.toString('base64');
}

const db = JSON.parse(fs.readFileSync(FULL_JSON, 'utf8'));
const rawItems = db.items || [];
const kept = [];
const pruned = [];

for (const it of rawItems) {
  const sku = cleanStr(it.sku).toUpperCase();
  it.sku = sku;
  it.cleanName = cleanStr(it.cleanName);
  it.title = cleanStr(it.title);

  if (sku === 'FUT109') {
    it.title = 'FUT109 4W E14 Dual White LED Candle Light (2.4GHz)';
    it.cleanName = '4W E14 Dual White LED Candle Light (2.4GHz)';
    it.category = 'Interior Lighting';
    it.subCategory = 'Candle Bulbs';
    it.imageUrl = fut109DataUri || it.imageUrl;
    it.thumb = fut109DataUri;
    it.capabilities = ['cct'];
    it.keySpecs = { power: '4W', voltage: '100-240VAC', flux: '400lm', cct: '2700K~6500K', ipRate: 'E14', controlDistance: '30m' };
    it.specs = {
      'Model No': 'FUT109', 'Power': '4W', 'Input Voltage': 'AC100~240V 50/60Hz',
      'Base Type': 'E14', 'Color Temperature': '2700K~6500K (Dual White)', 'Luminous Flux': '400LM',
      'CRI': '>80Ra', 'Beam Angle': '180°', 'Protocol': '2.4GHz RF', 'Control Distance': '30m',
    };
  }

  if (PRUNE_SKUS.has(sku) || (sku !== 'FUT109' && PRUNE_RE.test(it.cleanName))) {
    pruned.push(sku);
    continue;
  }

  const isTrueSpi = /^(?:ER5|E2-|E3-|SPI|BS64)/i.test(sku);
  it.capabilities = (it.capabilities || []).filter((c) => c !== 'spi_ddp');
  if (isTrueSpi) {
    it.capabilities.unshift('spi_ddp');
    it.subCategory = 'SPI / Pixel (DDP)';
  }

  it.cleanNameZh = toMandarinName(it.cleanName);
  kept.push(it);
}

// Sort Luminaires-First so "All Lights" starts with Interior Bulbs/Candles/Downlights!
kept.sort((a, b) => itemRank(a) - itemRank(b) || a.sku.localeCompare(b.sku));

const uiCatalog = [];
for (const item of kept) {
  let thumb = item.sku === 'FUT109' && fut109DataUri ? fut109DataUri : '';
  if (!thumb) {
    const diskImg = item.localImage ? path.join(ROOT, item.localImage.replace(/\//g, path.sep)) : '';
    if (diskImg && fs.existsSync(diskImg)) {
      try {
        const buf = await sharp(diskImg)
          .resize(72, 72, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
          .webp({ quality: 44, effort: 6 })
          .toBuffer();
        thumb = 'data:image/webp;base64,' + buf.toString('base64');
      } catch {}
    }
  }
  const compactSpecs = {};
  for (const [k, v] of Object.entries(item.specs || {}).slice(0, 14)) compactSpecs[cleanStr(k)] = cleanStr(v);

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
    imageUrl: item.sku === 'FUT109' && fut109DataUri ? fut109DataUri : item.imageUrl,
    thumb,
    protocolLabel: item.protocolLabel,
    capabilities: item.capabilities,
    compatibleRemotes: [],
    keySpecs: item.keySpecs,
    specs: compactSpecs,
    features: (item.features || []).slice(0, 5).map(cleanStr),
  });
}

const tsOut =
  '// Auto-generated Luminaires-First Curated Bilingual (EN / zh-CN) 2.4GHz MiBoxer Catalog\n' +
  'export interface EnrichedCatalogFixture {\n' +
  '  id: string;\n  sku: string;\n  ean?: string;\n  cleanName: string;\n  cleanNameZh?: string;\n  title: string;\n  category: string;\n  subCategory?: string;\n' +
  '  productUrl: string;\n  manualPdfUrl: string;\n  imageUrl: string;\n  thumb: string;\n' +
  '  protocolLabel: string;\n  capabilities: string[];\n  compatibleRemotes: string[];\n' +
  '  keySpecs: Record<string, string>;\n  specs: Record<string, string>;\n  features: string[];\n' +
  '}\n\n' +
  'export const ENRICHED_24GHZ_CATALOG: EnrichedCatalogFixture[] = ' + JSON.stringify(uiCatalog) + ';\n';

fs.writeFileSync(OUT_THUMBS, tsOut, 'utf8');
console.log(`Pruned ${pruned.length} wall switches/dimmers (${pruned.join(', ')}).`);
console.log(`Final Luminaires-First Catalog: ${uiCatalog.length} items. First 5 items: ${uiCatalog.slice(0, 5).map((x) => x.sku).join(', ')}`);