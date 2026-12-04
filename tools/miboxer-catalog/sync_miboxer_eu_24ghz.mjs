import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = 'C:\\Users\\Paul\\Dev\\smart-spaces-suite\\esp8266_milight_hub';
const requireFromWeb2 = createRequire(path.join(ROOT, 'web2', 'package.json'));
const sharp = requireFromWeb2('sharp');

const CAT_DIR = path.join(ROOT, 'tools', 'miboxer-catalog');
const IMG_DIR = path.join(CAT_DIR, 'images_eu');
const OUT_FULL = path.join(CAT_DIR, 'miboxer_eu_24ghz_catalog.json');
const OUT_DROPPED = path.join(CAT_DIR, 'miboxer_eu_dropped_audit.json');
const OUT_THUMBS = path.join(ROOT, 'web2', 'components', 'light', 'offline-catalog-thumbs.ts');

fs.mkdirSync(IMG_DIR, { recursive: true });

function curlGet(url, asBuffer = false) {
  try {
    const args = [
      '-sS', '-L', '--max-time', '20',
      '-A', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      '-H', 'Accept-Language: en-US,en;q=0.9',
      url,
    ];
    const buf = execFileSync('curl.exe', args, { maxBuffer: 25 * 1024 * 1024 });
    return asBuffer ? buf : buf.toString('utf8');
  } catch {
    return null;
  }
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|li|tr|div|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;/gi, '-')
    .replace(/&#215;|&times;/gi, '×')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function oneLine(s) {
  return stripHtml(s).replace(/\s+/g, ' ').trim();
}

// Target miboxer.eu categories covering Lights, LED Controllers, 230V Relays/Dimmers, and 2.4GHz Sensors
const TARGET_CATEGORIES = [
  { slug: 'interior-lighting', label: 'Interior Lighting' },
  { slug: 'outdoor-lighting', label: 'Outdoor Lighting' },
  { slug: 'led-controllers', label: 'LED Controllers' },
  { slug: '230v-solutions', label: '230V Solutions' },
  { slug: 'stair-light', label: 'Stair Lighting' },
  { slug: 'remote-control', label: 'Sensors & Gateways', onlySensorsAndGateways: true },
];

// Discover product links across paginated WooCommerce category pages on miboxer.eu
function discoverCategoryProducts(cat) {
  const found = new Map();
  for (let page = 1; page <= 6; page++) {
    const pageUrl = page === 1
      ? `https://miboxer.eu/product-category/${cat.slug}/`
      : `https://miboxer.eu/product-category/${cat.slug}/page/${page}/`;
    const html = curlGet(pageUrl);
    if (!html || /Page not found|404/i.test(html.slice(0, 1500))) break;

    const prodLinkRe = /href=["'](https?:\/\/miboxer\.eu\/product\/([^"'/?#]+)\/?)["']/gi;
    let m;
    let pageHits = 0;
    while ((m = prodLinkRe.exec(html)) !== null) {
      const link = `https://miboxer.eu/product/${m[2].toLowerCase()}/`;
      if (!found.has(link)) {
        found.set(link, { url: link, slug: m[2].toLowerCase(), category: cat.label, onlySensorsAndGateways: !!cat.onlySensorsAndGateways });
        pageHits++;
      }
    }
    if (pageHits === 0 || !html.includes(`/page/${page + 1}`)) break;
  }
  return Array.from(found.values());
}

// Passive accessories / non-2.4GHz items to exclude
const PASSIVE_OR_BARE_STRIP_RE = /\b(?:bare\s*board|led\s*strip\s*light|connector|mounting\s*clip|rail|wire\s*rope|power\s*cable|solderless)\b/i;
const HANDHELD_REMOTE_RE = /\b(?:handheld|knob\s*remote|vertical\s*remote|panel\s*remote|touch\s*rf.*remote|zone.*remote)\b/i;

function parseEuProductPage(html, entry) {
  const h1Match = html.match(/<h1[^>]*class="[^"]*product_title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i)
    || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const title = h1Match ? oneLine(h1Match[1]) : entry.slug.toUpperCase();

  // Extract Product code (SKU) and EAN from WooCommerce meta block
  const skuMatch = html.match(/Product\s*code:\s*<\/[^>]+>\s*<[^>]+>([^<]+)</i)
    || stripHtml(html).match(/Product\s*code:\s*([A-Z0-9][A-Z0-9._-]{1,20})/i)
    || stripHtml(html).match(/Model\s*No\.?:\s*([A-Z0-9][A-Z0-9._-]{1,20})/i);
  const sku = (skuMatch ? skuMatch[1].trim() : entry.slug).toUpperCase();

  const eanMatch = stripHtml(html).match(/EAN:\s*(\d{8,14})/i);
  const ean = eanMatch ? eanMatch[1].trim() : '';

  // Breadcrumb subcategory (e.g. Home / Interior lighting / Bulbs / ...)
  const crumbMatch = html.match(/<nav[^>]*class="[^"]*woocommerce-breadcrumb[^"]*"[^>]*>([\s\S]*?)<\/nav>/i);
  const breadcrumbs = crumbMatch
    ? oneLine(crumbMatch[1]).split('/').map((s) => s.trim()).filter(Boolean)
    : [];
  const subCategory = breadcrumbs.length >= 3 ? breadcrumbs[2] : entry.category;

  // Parse Specification table rows & key:value pairs
  const specs = {};
  const trRe = /<tr[^>]*>\s*<t[hd][^>]*>([\s\S]*?)<\/t[hd]>\s*<t[hd][^>]*>([\s\S]*?)<\/t[hd]>\s*<\/tr>/gi;
  let m;
  while ((m = trRe.exec(html)) !== null) {
    const k = oneLine(m[1]).replace(/[:：]+$/, '');
    const v = oneLine(m[2]);
    if (k && v && k.length < 52 && v.length < 200 && !/^(quantity|price)$/i.test(k)) {
      specs[k] = v;
    }
  }

  const lines = stripHtml(html).split('\n').map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i];
    const colonMatch = line.match(/^(Model No\.?|Product Name|Working Voltage|Input Voltage|Output Voltage|Output Current|Output|Total Output(?: Max)?|Power|Standby Power|Communication|Protocol|RF|Control Signal|Control Distance|2\.4G Control Distance|Color [Tt]emperature|Luminous Flux|Luminous [Ee]fficiency|Beam Angle|CRI|PF|IP [Rr]ating|IP [Rr]ate|Working Temperature|Microwave Frequency|Detection Angle|Detection Distance|Dimming Grayscale|Certification)\s*[:：]\s*(.+)$/i);
    if (colonMatch) {
      const k = colonMatch[1].replace(/\.$/, '').trim();
      if (!specs[k]) specs[k] = colonMatch[2].trim();
    }
  }

  // Feature bullets
  const features = [];
  const liRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  while ((m = liRe.exec(html)) !== null) {
    const txt = oneLine(m[1]);
    if (
      txt.length >= 16 &&
      txt.length <= 190 &&
      !/privacy policy|newsletter|wholesale|shipping|vat|cookie|choose a category/i.test(txt) &&
      /(?:2\.4G|RGB|CCT|dimm|brightness|color|mode|sync|transmi|remote|waterproof|IP\d\d|gateway|Matter|Alexa|beam|scene|channel|zone|distance|sensor|motion|radar|DND|PWM)/i.test(txt) &&
      !features.includes(txt)
    ) {
      features.push(txt);
    }
  }

  // Primary & gallery images from miboxer.eu
  const galleryUrls = [];
  const imgRe = /(?:data-large_image|data-src|href|src)=["'](https?:\/\/miboxer\.eu\/wp-content\/uploads\/[^"']+\.(?:webp|png|jpe?g))["']/gi;
  while ((m = imgRe.exec(html)) !== null) {
    const u = m[1];
    if (!/(?:150x150|100x100|300x300|logo|icon|flag|placeholder)/i.test(u) && !galleryUrls.includes(u)) {
      galleryUrls.push(u);
    }
  }
  // Fallback to 300x300 if no full-size image matched
  if (galleryUrls.length === 0) {
    const thumbRe = /src=["'](https?:\/\/miboxer\.eu\/wp-content\/uploads\/[^"']+\.(?:webp|png|jpe?g))["']/gi;
    while ((m = thumbRe.exec(html)) !== null) {
      if (!/(?:logo|icon|flag)/i.test(m[1]) && !galleryUrls.includes(m[1])) galleryUrls.push(m[1]);
    }
  }

  // Manual PDF
  const pdfMatch = html.match(/href=["'](https?:\/\/miboxer\.eu\/wp-content\/uploads\/[^"']+\.pdf)["']/i);
  const manualPdfUrl = pdfMatch ? pdfMatch[1] : '';

  // If crawling 'remote-control', keep ONLY Sensors (PIR1-RF, HPS1-RF, etc.), Gateways (WL-Box1/2, ZB-Box), and Repeaters (RP1) — not handheld/wall remotes
  const isSensorOrGateway = /\b(?:sensor|pir|radar|presence|repeater|gateway|wl-box|ml-box|rp1)\b/i.test(`${sku} ${title} ${subCategory}`);
  if (entry.onlySensorsAndGateways && (!isSensorOrGateway || HANDHELD_REMOTE_RE.test(title))) {
    return { keep: false, sku, title, url: entry.url, reason: 'Remote transmitter (excluded from controllable fixture/sensor catalog)' };
  }
  // In 230v-solutions, skip pure battery wall remotes like ESR2T-W if they don't switch a load or aren't a relay/dimmer/sensor
  if (HANDHELD_REMOTE_RE.test(title) && !/\b(?:switch|dimmer|relay|controller|plug|socket)\b/i.test(title)) {
    return { keep: false, sku, title, url: entry.url, reason: 'Wall remote transmitter (belongs in Remote Studio, not fixture catalog)' };
  }
  if (PASSIVE_OR_BARE_STRIP_RE.test(title)) {
    return { keep: false, sku, title, url: entry.url, reason: 'Passive bare LED strip / mounting accessory' };
  }

  // Verify 2.4GHz RF support
  const commSpec = [
    specs['Communication'],
    specs['Protocol'],
    specs['RF'],
    specs['Control Signal'],
    specs['Wireless'],
    specs['2.4G Control Distance'],
  ].filter(Boolean).join(' ');

  const fullText = `${sku} ${title} ${commSpec} ${ breadcrumbs.join(' ') } ${features.join(' ')}`;

  const hasPureZigbeeSuffix = /^[A-Z0-9-]+Z$/i.test(sku) && !/ZR$/i.test(sku) && !/2\.4\s*G/i.test(`${title} ${commSpec}`);
  const isPureNon24Bus = /\b(?:dali|dmx512|lora|433\s*mhz)\b/i.test(`${title} ${commSpec}`) && !/2\.4\s*G/i.test(`${title} ${commSpec}`);
  const mentions24G = /\b2[.,]4\s*g(?:hz)?\b/i.test(fullText)
    || /^(?:FUT0|FUT1|FUTC|FUTT|FUTD|HR\d|HW\d|HZ\d|SR\d|SM\d|SMZ\d|ML\d|MLZ\d|WL\d|LS2|PL\d|RL[12]-|SL[1-4]-|TRI-|PIR\d*-RF|HPS\d*-RF|RP1)/i.test(sku);

  if (hasPureZigbeeSuffix || isPureNon24Bus || !mentions24G) {
    return {
      keep: false,
      sku,
      title,
      url: entry.url,
      reason: hasPureZigbeeSuffix ? 'Zigbee-only (-Z without 2.4GHz RF)' : `Non-2.4GHz protocol (${commSpec || 'unverified'})`,
    };
  }

  // Classify capabilities cleanly (including Sensor / Relay / Repeater badges)
  const caps = [];
  if (/\bsensor|pir|radar|presence\b/i.test(`${sku} ${title}`)) caps.push('sensor');
  if (/5\s*in\s*1|rgb\s*\+\s*cct|rgbcct/i.test(fullText)) caps.push('rgb_cct');
  if (/5\s*in\s*1|\brgbw\b/i.test(fullText)) caps.push('rgbw');
  if (/5\s*in\s*1|\brgb\b/i.test(fullText) && !caps.includes('rgb_cct')) caps.push('rgb');
  if (/5\s*in\s*1|2\s*in\s*1|\bcct\b|dual\s*white|color\s*temperature/i.test(fullText)) caps.push('cct');
  if (/single\s*color|dimmer|triac|switch|plug|relay/i.test(fullText) && caps.length === 0) caps.push('dimmer');
  if (caps.length === 0) caps.push('rgb_cct');

  const finalCategory = isSensorOrGateway ? 'Sensors & RF Bridges' : entry.category;

  return {
    keep: true,
    data: {
      sku,
      ean,
      title,
      cleanName: title.replace(new RegExp('^' + sku + '\\s*[-–—·:]?\\s*', 'i'), '').trim() || title,
      category: finalCategory,
      subCategory,
      productUrl: entry.url,
      manualPdfUrl,
      imageUrl: galleryUrls[0] || '',
      galleryUrls: galleryUrls.slice(0, 6),
      localImage: '',
      protocolLabel: commSpec || (/\bmatter\b/i.test(title) ? 'Matter + 2.4GHz RF' : /\bzigbee\b/i.test(title) ? 'Zigbee 3.0 + 2.4GHz RF' : /\bwifi\b/i.test(title) ? 'WiFi + 2.4GHz RF' : '2.4GHz RF'),
      capabilities: caps,
      keySpecs: {
        power: specs['Power'] || specs['Total Output'] || specs['Total Output Max'] || specs['Output Current'] || '',
        voltage: specs['Input Voltage'] || specs['Working Voltage'] || '',
        flux: specs['Luminous Flux'] || specs['Output'] || '',
        cct: specs['Color Temperature'] || specs['Color temperature'] || '',
        ipRate: specs['IP Rating'] || specs['IP Rate'] || '',
        controlDistance: specs['Control Distance'] || specs['2.4G Control Distance'] || '30m',
      },
      specs,
      features: features.slice(0, 8),
    },
  };
}

console.log('=== Discovering products across miboxer.eu categories ===');
const allDiscovered = new Map();
for (const cat of TARGET_CATEGORIES) {
  const items = discoverCategoryProducts(cat);
  console.log(`  - ${cat.label.padEnd(22)}: ${items.length} product URLs found`);
  for (const it of items) {
    if (!allDiscovered.has(it.url)) allDiscovered.set(it.url, it);
  }
}

// Ensure FUT108, FUT109, FUT105, FUTC12, PIR1-RF, HPS1-RF are explicitly queued even if archived on category pages
const explicitMustCheck = [
  { url: 'https://miboxer.eu/product/fut108/', slug: 'fut108', category: 'Interior Lighting' },
  { url: 'https://miboxer.eu/product/fut109/', slug: 'fut109', category: 'Interior Lighting' },
  { url: 'https://miboxer.eu/product/fut105/', slug: 'fut105', category: 'Interior Lighting' },
  { url: 'https://miboxer.eu/product/futc12/', slug: 'futc12', category: 'Outdoor Lighting' },
  { url: 'https://miboxer.eu/product/pir1-rf/', slug: 'pir1-rf', category: 'Sensors & RF Bridges' },
  { url: 'https://miboxer.eu/product/hps1-rf/', slug: 'hps1-rf', category: 'Sensors & RF Bridges' },
];
for (const ex of explicitMustCheck) {
  if (!allDiscovered.has(ex.url)) allDiscovered.set(ex.url, ex);
}

const queue = Array.from(allDiscovered.values());
console.log(`\nCrawling ${queue.length} unique miboxer.eu product pages for 2.4GHz verification & metadata...\n`);

const keptItems = [];
const droppedItems = [];

for (let i = 0; i < queue.length; i++) {
  const entry = queue[i];
  process.stdout.write(`[${i + 1}/${queue.length}] ${entry.slug.padEnd(22)} `);
  const html = curlGet(entry.url);
  if (!html || /Page not found|error404/i.test(html.slice(0, 2000))) {
    console.log('SKIP (404 / archived)');
    continue;
  }

  const res = parseEuProductPage(html, entry);
  if (!res.keep) {
    console.log(`DROP (${res.reason})`);
    droppedItems.push(res);
    continue;
  }

  const prod = res.data;
  if (prod.imageUrl) {
    const ext = path.extname(new URL(prod.imageUrl).pathname) || '.webp';
    const fname = `${prod.sku.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}${ext}`;
    const fullImgPath = path.join(IMG_DIR, fname);
    if (!fs.existsSync(fullImgPath)) {
      const imgBuf = curlGet(prod.imageUrl, true);
      if (imgBuf && imgBuf.length > 200) fs.writeFileSync(fullImgPath, imgBuf);
    }
    if (fs.existsSync(fullImgPath)) {
      prod.localImage = `tools/miboxer-catalog/images_eu/${fname}`;
    }
  }

  console.log(`KEEP -> ${prod.sku.padEnd(12)} [${prod.category}] (${Object.keys(prod.specs).length} specs)`);
  keptItems.push(prod);
}

// Sort cleanly by Category -> SKU
keptItems.sort((a, b) => a.category.localeCompare(b.category) || a.sku.localeCompare(b.sku));

fs.writeFileSync(OUT_FULL, JSON.stringify({ source: 'https://miboxer.eu', generatedAt: new Date().toISOString(), count: keptItems.length, items: keptItems }, null, 2) + '\n', 'utf8');
fs.writeFileSync(OUT_DROPPED, JSON.stringify({ droppedCount: droppedItems.length, items: droppedItems }, null, 2) + '\n', 'utf8');

// Pack compact 64x64 WebP offline thumbnails so even 140+ items stay well under ESP32 flash limits
const uiCatalog = [];
let webpBytes = 0;

for (const item of keptItems) {
  let thumb = '';
  const diskImg = item.localImage ? path.join(ROOT, item.localImage.replace(/\//g, path.sep)) : '';
  if (diskImg && fs.existsSync(diskImg)) {
    try {
      const buf = await sharp(diskImg)
        .resize(64, 64, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
        .webp({ quality: 36, effort: 6 })
        .toBuffer();
      webpBytes += buf.length;
      thumb = 'data:image/webp;base64,' + buf.toString('base64');
    } catch {}
  }

  // Keep top 12 specs in firmware bundle so flash stays lean while full specs remain in miboxer_eu_24ghz_catalog.json
  const compactSpecs = {};
  for (const [k, v] of Object.entries(item.specs).slice(0, 12)) compactSpecs[k] = v;

  uiCatalog.push({
    id: `${item.sku.toLowerCase()}-${uiCatalog.length}`,
    sku: item.sku,
    ean: item.ean || '',
    cleanName: item.cleanName,
    title: item.title,
    category: item.category,
    subCategory: item.subCategory || '',
    productUrl: item.productUrl,
    manualPdfUrl: item.manualPdfUrl,
    imageUrl: item.imageUrl,
    thumb,
    protocolLabel: item.protocolLabel,
    capabilities: item.capabilities,
    compatibleRemotes: [],
    keySpecs: item.keySpecs,
    specs: compactSpecs,
    features: item.features.slice(0, 5),
  });
}

const tsModule =
  '// Auto-generated from https://miboxer.eu — Verified 2.4GHz Lights, LED Controllers, 230V Solutions & Sensors\n' +
  'export interface EnrichedCatalogFixture {\n' +
  '  id: string;\n  sku: string;\n  ean?: string;\n  cleanName: string;\n  title: string;\n  category: string;\n  subCategory?: string;\n' +
  '  productUrl: string;\n  manualPdfUrl: string;\n  imageUrl: string;\n  thumb: string;\n' +
  '  protocolLabel: string;\n  capabilities: string[];\n  compatibleRemotes: string[];\n' +
  '  keySpecs: Record<string, string>;\n  specs: Record<string, string>;\n  features: string[];\n' +
  '}\n\n' +
  'export const ENRICHED_24GHZ_CATALOG: EnrichedCatalogFixture[] = ' + JSON.stringify(uiCatalog) + ';\n';

fs.writeFileSync(OUT_THUMBS, tsModule, 'utf8');

const summaryByCat = {};
for (const k of keptItems) summaryByCat[k.category] = (summaryByCat[k.category] || 0) + 1;
console.log('\n=== miboxer.eu 2.4GHz Catalog Summary ===');
for (const [cat, cnt] of Object.entries(summaryByCat)) console.log(`  ${cat.padEnd(25)}: ${cnt}`);
console.log(`Total 2.4GHz items packed : ${keptItems.length} (Dropped non-2.4GHz/remotes: ${droppedItems.length})`);
console.log(`Offline WebP flash size   : ${Math.round(webpBytes / 1024)} KB`);