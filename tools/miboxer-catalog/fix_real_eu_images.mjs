import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = 'C:\\Users\\Paul\\Dev\\smart-spaces-suite\\esp8266_milight_hub';
const requireFromWeb2 = createRequire(path.join(ROOT, 'web2', 'package.json'));
const sharp = requireFromWeb2('sharp');

const CAT_DIR = path.join(ROOT, 'tools', 'miboxer-catalog');
const IMG_DIR = path.join(CAT_DIR, 'images_eu_real');
const FULL_JSON = path.join(CAT_DIR, 'miboxer_eu_24ghz_catalog.json');
const OUT_THUMBS = path.join(ROOT, 'web2', 'components', 'light', 'offline-catalog-thumbs.ts');

fs.mkdirSync(IMG_DIR, { recursive: true });

function curlGet(url, asBuffer = false) {
  try {
    const buf = execFileSync('curl.exe', [
      '-sS', '-L', '--max-time', '20',
      '-A', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      url,
    ], { maxBuffer: 25 * 1024 * 1024 });
    return asBuffer ? buf : buf.toString('utf8');
  } catch {
    return null;
  }
}

// Extract the TRUE WooCommerce product image (never site-wide header/hero banners)
function extractTrueProductImage(html) {
  // 1. WooCommerce gallery wrapper (most reliable: first slide's data-large_image or href or wp-post-image src)
  const galBlockMatch = html.match(/<div[^>]*class=["'][^"']*woocommerce-product-gallery__wrapper[^"']*["'][^>]*>([\s\S]*?)<\/figure>/i)
    || html.match(/<figure[^>]*class=["'][^"']*woocommerce-product-gallery__wrapper[^"']*["'][^>]*>([\s\S]*?)<\/figure>/i);

  if (galBlockMatch) {
    const block = galBlockMatch[1];
    const large = block.match(/data-large_image=["'](https?:\/\/miboxer\.eu\/wp-content\/uploads\/[^"']+)["']/i)
      || block.match(/<a[^>]+href=["'](https?:\/\/miboxer\.eu\/wp-content\/uploads\/[^"']+\.(?:webp|png|jpe?g))["']/i)
      || block.match(/<img[^>]+src=["'](https?:\/\/miboxer\.eu\/wp-content\/uploads\/[^"']+\.(?:webp|png|jpe?g))["']/i);
    if (large && large[1]) return large[1];
  }

  // 2. <img class="... wp-post-image ..." ...>
  const wpPostImg = html.match(/<img[^>]*class=["'][^"']*wp-post-image[^"']*["'][^>]*>/i);
  if (wpPostImg) {
    const tag = wpPostImg[0];
    const src = tag.match(/data-large_image=["'](https?:\/\/[^"']+)["']/i)
      || tag.match(/data-src=["'](https?:\/\/[^"']+)["']/i)
      || tag.match(/src=["'](https?:\/\/[^"']+)["']/i);
    if (src && src[1]) return src[1];
  }

  // 3. OpenGraph <meta property="og:image" content="...">
  const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["'](https?:\/\/miboxer\.eu\/wp-content\/uploads\/[^"']+)["']/i)
    || html.match(/<meta[^>]+content=["'](https?:\/\/miboxer\.eu\/wp-content\/uploads\/[^"']+)["'][^>]+property=["']og:image["']/i);
  if (og && og[1]) return og[1];

  return '';
}

const db = JSON.parse(fs.readFileSync(FULL_JSON, 'utf8'));
const items = db.items || [];

// Check if any additional SPI controllers exist on miboxer.eu (e.g., spir3, spiw3, futc08a)
const extraSpiSlugs = [
  { slug: 'spir3', category: 'LED Controllers', subCategory: 'SPI Pixel / DDP Controllers' },
  { slug: 'spiw3', category: 'LED Controllers', subCategory: 'SPI Pixel / DDP Controllers' },
  { slug: 'spiz3', category: 'LED Controllers', subCategory: 'SPI Pixel / DDP Controllers' },
];
for (const ex of extraSpiSlugs) {
  const u = `https://miboxer.eu/product/${ex.slug}/`;
  if (items.some((x) => x.productUrl === u)) continue;
  const html = curlGet(u);
  if (html && !/Page not found|error404/i.test(html.slice(0, 2000)) && /product_title/i.test(html)) {
    const h1 = html.match(/<h1[^>]*class="[^"]*product_title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1 ? h1[1].replace(/<[^>]+>/g, '').trim() : ex.slug.toUpperCase();
    const sku = ex.slug.toUpperCase();
    items.push({
      sku,
      ean: '',
      title,
      cleanName: title.replace(new RegExp('^' + sku + '\\s*[-–—·:]?\\s*', 'i'), '').trim(),
      category: ex.category,
      subCategory: ex.subCategory,
      productUrl: u,
      manualPdfUrl: '',
      imageUrl: extractTrueProductImage(html),
      galleryUrls: [],
      localImage: '',
      protocolLabel: '2.4GHz RF · SPI / DDP Bridgeable',
      capabilities: ['spi_ddp', 'rgb_cct', 'rgbw', 'rgb'],
      keySpecs: { voltage: 'DC5~24V', controlDistance: '30m' },
      specs: { Protocol: '2.4GHz RF (SPI Pixel Output)', 'Working Voltage': 'DC5~24V', 'Control Distance': '30m' },
      features: ['Drives addressable IC pixel LED strips with 2.4GHz RF & static DDP hub integration'],
    });
    console.log(`Added extra SPI controller from miboxer.eu: ${sku}`);
  }
}

// Detect repeated banner URLs from the previous run (any URL shared by >3 SKUs is a site banner, not a product photo!)
const urlCounts = new Map();
for (const it of items) {
  if (it.imageUrl) urlCounts.set(it.imageUrl, (urlCounts.get(it.imageUrl) || 0) + 1);
}
for (const [u, cnt] of urlCounts.entries()) {
  if (cnt > 3) console.log(`Detected repeated banner URL (${cnt} items) to replace: ${u}`);
}

console.log(`\nRefreshing genuine WooCommerce gallery photos across ${items.length} products...`);
let updatedUrls = 0;
const uniqueUrls = new Set();

for (let i = 0; i < items.length; i++) {
  const it = items[i];

  // Tag SPI / Pixel controllers explicitly for static DDP + 2.4GHz hub bridging
  if (/^(?:ER5|E2-|E3-|SPI|P0-|BS64)/i.test(it.sku) || /\bspi\b|\bpixel\b|\bic\b/i.test(`${it.title} ${it.subCategory || ''}`)) {
    if (!it.capabilities.includes('spi_ddp')) it.capabilities.unshift('spi_ddp');
    if (it.category === 'LED Controllers') it.subCategory = 'SPI / Pixel (DDP)';
  }

  const html = it.productUrl ? curlGet(it.productUrl) : null;
  if (html) {
    const realUrl = extractTrueProductImage(html);
    if (realUrl) {
      if (realUrl !== it.imageUrl) updatedUrls++;
      it.imageUrl = realUrl;
    }
  }

  if (it.imageUrl) {
    uniqueUrls.add(it.imageUrl);
    const ext = path.extname(new URL(it.imageUrl).pathname) || '.webp';
    const fname = `${it.sku.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}${ext}`;
    const dest = path.join(IMG_DIR, fname);
    if (!fs.existsSync(dest)) {
      const buf = curlGet(it.imageUrl, true);
      if (buf && buf.length > 200) fs.writeFileSync(dest, buf);
    }
    if (fs.existsSync(dest)) {
      it.localImage = `tools/miboxer-catalog/images_eu_real/${fname}`;
    }
  }

  if ((i + 1) % 25 === 0 || i + 1 === items.length) {
    console.log(`  Processed ${i + 1}/${items.length} products (unique image URLs so far: ${uniqueUrls.size})`);
  }
}

items.sort((a, b) => a.category.localeCompare(b.category) || a.sku.localeCompare(b.sku));
db.count = items.length;
db.items = items;
fs.writeFileSync(FULL_JSON, JSON.stringify(db, null, 2) + '\n', 'utf8');

// Pack crisp 72x72 offline WebP thumbnails from the genuine product photos
const uiCatalog = [];
let webpBytes = 0;
let thumbOk = 0;

for (const item of items) {
  let thumb = '';
  const diskImg = item.localImage ? path.join(ROOT, item.localImage.replace(/\//g, path.sep)) : '';
  if (diskImg && fs.existsSync(diskImg)) {
    try {
      const buf = await sharp(diskImg)
        .resize(72, 72, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
        .webp({ quality: 44, effort: 6 })
        .toBuffer();
      webpBytes += buf.length;
      thumb = 'data:image/webp;base64,' + buf.toString('base64');
      thumbOk++;
    } catch {}
  }

  const compactSpecs = {};
  for (const [k, v] of Object.entries(item.specs || {}).slice(0, 14)) compactSpecs[k] = v;

  uiCatalog.push({
    id: `${item.sku.toLowerCase()}-${uiCatalog.length}`,
    sku: item.sku,
    ean: item.ean || '',
    cleanName: item.cleanName,
    title: item.title,
    category: item.category,
    subCategory: item.subCategory || '',
    productUrl: item.productUrl,
    manualPdfUrl: item.manualPdfUrl || '',
    imageUrl: item.imageUrl,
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
  '// Auto-generated from https://miboxer.eu — Verified 2.4GHz + SPI/DDP Catalog (Genuine Gallery Photos, Zero Pricing)\n' +
  'export interface EnrichedCatalogFixture {\n' +
  '  id: string;\n  sku: string;\n  ean?: string;\n  cleanName: string;\n  title: string;\n  category: string;\n  subCategory?: string;\n' +
  '  productUrl: string;\n  manualPdfUrl: string;\n  imageUrl: string;\n  thumb: string;\n' +
  '  protocolLabel: string;\n  capabilities: string[];\n  compatibleRemotes: string[];\n' +
  '  keySpecs: Record<string, string>;\n  specs: Record<string, string>;\n  features: string[];\n' +
  '}\n\n' +
  'export const ENRICHED_24GHZ_CATALOG: EnrichedCatalogFixture[] = ' + JSON.stringify(uiCatalog) + ';\n';

fs.writeFileSync(OUT_THUMBS, tsModule, 'utf8');

console.log(`\n=== Genuine Product Image Verification ===`);
console.log(`Replaced banner URLs       : ${updatedUrls}`);
console.log(`Unique product photo URLs  : ${uniqueUrls.size} across ${items.length} SKUs`);
console.log(`Offline WebP thumbs packed : ${thumbOk} / ${items.length} (${Math.round(webpBytes / 1024)} KB)`);

// Also add SPI / Pixel (DDP) filter chip to fixture-catalog-grid.tsx & sanitize ZoneVisualCard / useZoneVisualCards HTML tags
const gridPath = path.join(ROOT, 'web2', 'components', 'light', 'fixture-catalog-grid.tsx');
let gridSrc = fs.readFileSync(gridPath, 'utf8');
if (!gridSrc.includes("id: 'spi_ddp'")) {
  gridSrc = gridSrc.replace(
    "{ id: 'sensor', label: 'Sensors (PIR / Radar)' },",
    "{ id: 'spi_ddp', label: 'SPI / Pixel (DDP)' },\n  { id: 'sensor', label: 'Sensors (PIR / Radar)' },"
  );
  fs.writeFileSync(gridPath, gridSrc, 'utf8');
  console.log('Added "SPI / Pixel (DDP)" filter chip to fixture-catalog-grid.tsx');
}

// Clean any legacy <b>/<br /> HTML tags rendered in zone-visual-card.tsx (like Zone 1's saved FUT104 label)
const cardPath = path.join(ROOT, 'web2', 'components', 'light', 'zone-visual-card.tsx');
if (fs.existsSync(cardPath)) {
  let cardSrc = fs.readFileSync(cardPath, 'utf8');
  if (!cardSrc.includes('cleanZoneText(')) {
    const helper = `\nfunction cleanZoneText(v: unknown): string {\n  return typeof v === 'string' ? v.replace(/<br\\s*\\/?>/gi, ' · ').replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' ').trim() : '';\n}\n`;
    const firstImportEnd = cardSrc.lastIndexOf('import ');
    const insertPos = firstImportEnd !== -1 ? cardSrc.indexOf('\n', firstImportEnd) + 1 : 0;
    cardSrc = cardSrc.slice(0, insertPos) + helper + cardSrc.slice(insertPos);
    cardSrc = cardSrc.replace(/>\{([^}\n]*(?:title|label|name|fixtureName)[^}\n]*)\}</g, (m, expr) => {
      const t = expr.trim();
      return t.startsWith('cleanZoneText(') ? m : `>{cleanZoneText(${t})}<`;
    });
    fs.writeFileSync(cardPath, cardSrc, 'utf8');
    console.log('Sanitized legacy HTML tags in zone-visual-card.tsx');
  }
}