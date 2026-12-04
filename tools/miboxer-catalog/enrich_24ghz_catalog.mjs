import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = 'C:\\Users\\Paul\\Dev\\smart-spaces-suite\\esp8266_milight_hub';
const requireFromWeb2 = createRequire(path.join(ROOT, 'web2', 'package.json'));
const sharp = requireFromWeb2('sharp');

const CAT_DIR = path.join(ROOT, 'tools', 'miboxer-catalog');
const IMG_DIR = path.join(CAT_DIR, 'images');
const IN_CAT = path.join(CAT_DIR, 'catalog.json');
const OUT_FULL = path.join(CAT_DIR, 'catalog_24ghz_enriched.json');
const OUT_THUMBS = path.join(ROOT, 'web2', 'components', 'light', 'offline-catalog-thumbs.ts');

fs.mkdirSync(IMG_DIR, { recursive: true });

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/json,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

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
    .replace(/&#8243;/gi, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function oneLine(s) {
  return stripHtml(s).replace(/\s+/g, ' ').trim();
}

const JUNK_TITLES = new Set([
  'miboxer', 'milight', 'bank', 'paypal', 'visa', 'mastercard', 'maestro',
  'amex', 'western union', 'stripe', 'alipay', 'wechat', 'logo', 'qrcode', 'qr'
]);

const EXCLUDE_NON_24G_RE = /\b(?:lora|433\s*mhz|dmx512|dmx\s*&\s*rdm|\brdm\b|\bdali\b|push\s*to\s*dali|0-10v\s*dimm|1-10v|triac\s*dimmer(?!.*2\.4g)|surface-mounted\s*rail|recessed\s*rail|magnetic\s*rail|magnetic\s*driver|bus\s*power\s*supply|power\s*driver|connector|corner\s*joint|wire\s*rope)\b/i;

function extractSku(title, url = '', bodySku = '') {
  if (bodySku && /^[A-Z0-9][A-Z0-9-]{1,14}$/i.test(bodySku.trim())) return bodySku.trim().toUpperCase();
  const clean = oneLine(title);
  const m1 = clean.match(/^([A-Z]{1,5}\d{1,4}[A-Z0-9-]{0,5}|WL-[A-Z0-9-]+|SPI[A-Z0-9-]+|FUT[A-Z0-9-]+|LS\d+[A-Z0-9-]*|PA\d+[A-Z0-9-]*|PL\d+[A-Z0-9-]*|HR\d+[A-Z0-9-]*|[BTKCS]\d{1,2}[A-Z0-9-]*)\b/i);
  if (m1) return m1[1].toUpperCase();
  const slug = (url.split('/product/')[1] || '').replace(/\/$/, '');
  const m2 = slug.match(/^([a-z]{1,5}\d{1,4}[a-z0-9]{0,4})\b/i);
  return m2 ? m2[1].toUpperCase() : '';
}

async function fetchText(url, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function buildWpProductIndex() {
  const seen = new Set();
  const list = [];

  const addEntry = (link, title = '') => {
    if (!link || !link.includes('/product/')) return;
    const cleanLink = link.split('?')[0].replace(/\/$/, '');
    if (seen.has(cleanLink)) return;
    seen.add(cleanLink);
    const slug = (cleanLink.split('/product/')[1] || '').toLowerCase();
    list.push({ link: cleanLink, title: oneLine(title) || slug.replace(/-/g, ' '), slug });
  };

  // Try WP product sitemaps first (fastest complete index of /product/... URLs)
  const sitemapCandidates = [
    'https://miboxer.com/product-sitemap.xml',
    'https://miboxer.com/product-sitemap1.xml',
    'https://miboxer.com/product-sitemap2.xml',
    'https://miboxer.com/wp-sitemap-posts-product-1.xml',
    'https://miboxer.com/sitemap_index.xml',
  ];

  for (const smUrl of sitemapCandidates) {
    const xml = await fetchText(smUrl, 12000);
    if (!xml) continue;
    const locRe = /<loc>(https?:\/\/miboxer\.com\/[^<]+)<\/loc>/gi;
    let m;
    const childSitemaps = [];
    while ((m = locRe.exec(xml)) !== null) {
      const loc = m[1].trim();
      if (loc.includes('/product/')) addEntry(loc);
      else if (/product.*sitemap.*\.xml/i.test(loc) && !sitemapCandidates.includes(loc)) childSitemaps.push(loc);
    }
    for (const child of childSitemaps) {
      const cXml = await fetchText(child, 12000);
      if (!cXml) continue;
      while ((m = locRe.exec(cXml)) !== null) {
        if (m[1].includes('/product/')) addEntry(m[1].trim());
      }
    }
  }

  // Also check WP REST API if enabled
  for (let page = 1; page <= 6; page++) {
    const txt = await fetchText(`https://miboxer.com/wp-json/wp/v2/product?per_page=100&page=${page}`, 12000);
    if (!txt) break;
    try {
      const arr = JSON.parse(txt);
      if (!Array.isArray(arr) || arr.length === 0) break;
      for (const p of arr) {
        if (p?.link) addEntry(p.link, p.title?.rendered || '');
      }
      if (arr.length < 100) break;
    } catch {
      break;
    }
  }

  console.log(`Indexed ${list.length} product URLs from miboxer.com.`);
  return list;
}

async function matchProductUrl(item, wpIndex) {
  if (item.productUrl && /^https?:\/\/miboxer\.com\/product\//i.test(item.productUrl)) {
    return item.productUrl;
  }
  const rawTitle = oneLine(item.title || '');
  const sku = extractSku(rawTitle);
  const slugifiedTitle = rawTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  if (sku) {
    const skuLower = sku.toLowerCase();
    const exactSkuHit = wpIndex.find((p) =>
      p.slug === skuLower ||
      p.slug.startsWith(skuLower + '-') ||
      p.title.toLowerCase().startsWith(skuLower + ' ')
    );
    if (exactSkuHit) return exactSkuHit.link;
  }

  const titleHit = wpIndex.find((p) =>
    p.slug === slugifiedTitle ||
    (slugifiedTitle.length > 10 && (p.slug.includes(slugifiedTitle) || slugifiedTitle.includes(p.slug)))
  );
  if (titleHit) return titleHit.link;

  // Live search fallback on miboxer.com for SKU or title
  const q = sku || rawTitle.split(' ').slice(0, 4).join(' ');
  if (q) {
    const searchHtml = await fetchText(`https://miboxer.com/?s=${encodeURIComponent(q)}&post_type=product`, 12000);
    if (searchHtml) {
      const linkMatch = searchHtml.match(/href=["'](https?:\/\/miboxer\.com\/product\/[^"'/?#]+)\/?["']/i);
      if (linkMatch) return linkMatch[1];
    }
  }
  return '';
}

function parseProductDetailHtml(html, url, fallbackItem) {
  const h1Match = html.match(/<h1[^>]*class="[^"]*product_title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i)
    || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const pageTitle = h1Match ? oneLine(h1Match[1]) : oneLine(fallbackItem.title || '');

  const specs = {};
  const trRe = /<tr[^>]*>\s*<t[hd][^>]*>([\s\S]*?)<\/t[hd]>\s*<t[hd][^>]*>([\s\S]*?)<\/t[hd]>\s*<\/tr>/gi;
  let m;
  while ((m = trRe.exec(html)) !== null) {
    const k = oneLine(m[1]).replace(/[:：]+$/, '');
    const v = oneLine(m[2]);
    if (k && v && k.length < 48 && v.length < 180) specs[k] = v;
  }

  const plainLines = stripHtml(html).split('\n').map((l) => l.trim()).filter(Boolean);
  const SPEC_KEYS_RE = /^(Product Name|Model No\.?|Input Voltage|Working Voltage|Output Voltage|Output Current|Power|Standby Power(?: Consumption)?|PF|CRI|Color [Tt]emperature|Luminous Flux|Luminous [Ee]fficiency|Beam Angle|Protocol|RF|Wireless(?: Technology| Frequency)?|Modulation(?: Method)?|Transmitting Power|Control Distance|IP [Rr]ate|IP [Rr]ating|Working Temperature|Illumination Distance|Dimming Grayscale|Dimming Range|Dimming Curve|EMC Standard(?: \(EMC\))?|Safety Standard(?: \(LVD\))?|Radio Equipment(?: \(RED\))?|Certification|Housing Material|Cutout Size|Size|Dimensions)\s*[:：]\s*(.+)$/i;

  for (const line of plainLines) {
    const km = line.match(SPEC_KEYS_RE);
    if (km) {
      const key = km[1].trim().replace(/\.$/, '');
      const val = km[2].trim();
      if (!specs[key] && val.length < 180) specs[key] = val;
    }
  }

  const features = [];
  const liRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  while ((m = liRe.exec(html)) !== null) {
    const txt = oneLine(m[1]);
    if (
      txt.length >= 14 &&
      txt.length <= 180 &&
      /(?:2\.4G|RGB|CCT|dimm|brightness|color|mode|sync|transmi|remote|waterproof|IP6\d|gateway|Alexa|beam|scene|channel|zone|distance|DND)/i.test(txt) &&
      !features.includes(txt)
    ) {
      features.push(txt);
    }
  }

  const pdfUrls = [];
  const pdfRe = /href=["'](https?:\/\/[^"']+\.pdf(?:\?[^"']*)?)["']/gi;
  while ((m = pdfRe.exec(html)) !== null) {
    if (!pdfUrls.includes(m[1])) pdfUrls.push(m[1]);
  }

  const galleryUrls = [];
  const imgRe = /(?:data-large_image|data-src|src)=["'](https?:\/\/miboxer\.com\/wp-content\/uploads\/[^"']+\.(?:webp|png|jpe?g))["']/gi;
  while ((m = imgRe.exec(html)) !== null) {
    const u = m[1];
    if (!/(?:logo|paypal|visa|mastercard|150x150|100x100|miboxer-e1670895333377|qrcode|icon)/i.test(u) && !galleryUrls.includes(u)) {
      galleryUrls.push(u);
    }
  }

  const remotes = [];
  const remMatches = stripHtml(html).match(/\b(?:FUT0(?:06|07|87|88|89|90|91|92|95|96)[A-Z0-9-]*|[BTKS][0-8](?:-[A-Z])?|C[1-9]\d?|WL-Box[12]|ZB-Box[123])\b/gi) || [];
  for (const r of remMatches) {
    const up = r.toUpperCase();
    if (!remotes.includes(up)) remotes.push(up);
  }

  const sku = extractSku(pageTitle, url, specs['Model No'] || specs['Model No.']);
  const cleanName = pageTitle
    .replace(new RegExp('^' + sku + '\\s*[-–—·:]?\\s*', 'i'), '')
    .trim() || pageTitle;

  const fullCorpus = [pageTitle, url, JSON.stringify(specs), features.join(' ')].join(' ');
  const protocolField = `${specs['Protocol'] || ''} ${specs['RF'] || ''} ${specs['Wireless'] || ''} ${specs['Wireless Frequency'] || ''}`;
  const hasExplicit24G = /\b2[.,]4\s*g(?:hz)?\b/i.test(fullCorpus);
  const isPureLoRaOrDmxOrDali = /\b(?:lora|433\s*mhz|dali)\b/i.test(protocolField || pageTitle) && !/\b2[.,]4\s*g/i.test(protocolField || pageTitle);
  const isDmxOnly = /\bdmx512\b/i.test(pageTitle) && !/\b2[.,]4\s*g/i.test(fullCorpus);
  const isPassiveHardware = EXCLUDE_NON_24G_RE.test(pageTitle) && !hasExplicit24G;

  const supports24GHz = hasExplicit24G && !isPureLoRaOrDmxOrDali && !isDmxOnly && !isPassiveHardware;

  const caps = [];
  if (/rgb\s*\+\s*cct|rgbcct/i.test(fullCorpus)) caps.push('rgb_cct');
  if (/\brgbw\b/i.test(fullCorpus)) caps.push('rgbw');
  if (/\brgb\b/i.test(fullCorpus) && !caps.includes('rgb_cct') && !caps.includes('rgbw')) caps.push('rgb');
  if (/\bcct\b|dual\s*white|2700\s*[~-]\s*6500k/i.test(fullCorpus)) caps.push('cct');
  if (/single\s*color|dimmer|brightness/i.test(fullCorpus) && caps.length === 0) caps.push('dimmer');
  if (caps.length === 0) caps.push('rgb_cct');

  return {
    sku: sku || '2.4G',
    title: pageTitle,
    cleanName,
    category: fallbackItem.category || '2.4ghz-lighting',
    productUrl: url,
    imageUrl: fallbackItem.imageUrl || galleryUrls[0] || '',
    localImage: fallbackItem.localImage || '',
    galleryUrls: galleryUrls.slice(0, 6),
    manualPdfUrl: pdfUrls[0] || '',
    supports24GHz,
    protocolLabel: specs['Protocol'] || specs['RF'] || (/\bzigbee/i.test(pageTitle) ? 'Zigbee 3.0 + 2.4GHz RF' : '2.4GHz RF'),
    capabilities: caps,
    compatibleRemotes: remotes,
    keySpecs: {
      power: specs['Power'] || '',
      voltage: specs['Input Voltage'] || specs['Working Voltage'] || '',
      flux: specs['Luminous Flux'] || '',
      cct: specs['Color temperature'] || specs['Color Temperature'] || '',
      cri: specs['CRI'] || '',
      beamAngle: specs['Beam Angle'] || '',
      ipRate: specs['IP rate'] || specs['IP Rate'] || specs['IP Rating'] || '',
      controlDistance: specs['Control Distance'] || '30m',
      dimming: specs['Dimming Range'] || specs['Dimming Grayscale'] || '',
    },
    specs,
    features: features.slice(0, 10),
  };
}

const rawCat = JSON.parse(fs.readFileSync(IN_CAT, 'utf8'));
const seedItems = Array.isArray(rawCat) ? rawCat : (rawCat.items ?? []);

if (!seedItems.some((x) => /futc12/i.test(String(x.title || '') + String(x.productUrl || '')))) {
  seedItems.push({
    category: 'outdoor-lighting',
    title: 'FUTC12 50W RGB+CCT Smart LED Garden Light (2.4GHz)',
    productUrl: 'https://miboxer.com/product/futc12-50w-rgbcct-smart-led-garden-light-2-4ghz',
    imageUrl: '',
    localImage: '',
  });
}

const wpIndex = await buildWpProductIndex();
const enriched24G = [];
const dropped = [];

for (let i = 0; i < seedItems.length; i++) {
  const seed = seedItems[i];
  const seedTitle = oneLine(seed.title || '');
  const lower = seedTitle.toLowerCase();

  if (!seedTitle || JUNK_TITLES.has(lower)) {
    dropped.push({ title: seedTitle || '(empty)', reason: 'Website icon / payment badge' });
    continue;
  }

  if (EXCLUDE_NON_24G_RE.test(seedTitle) && !/\b2[.,]4\s*g/i.test(seedTitle)) {
    dropped.push({ title: seedTitle, reason: 'Non-2.4GHz protocol (LoRa / DMX / DALI / Passive hardware)' });
    continue;
  }

  const prodUrl = await matchProductUrl(seed, wpIndex);
  process.stdout.write(`[${i + 1}/${seedItems.length}] ${seedTitle.slice(0, 46)}... `);

  if (prodUrl) {
    const html = await fetchText(prodUrl, 15000);
    if (html) {
      const parsed = parseProductDetailHtml(html, prodUrl, seed);
      if (!parsed.supports24GHz) {
        console.log('DROPPED (No 2.4GHz RF on spec sheet)');
        dropped.push({ title: parsed.title, reason: `Spec protocol: ${parsed.protocolLabel || 'Non-2.4GHz'}` });
        continue;
      }

      if ((!parsed.localImage || !fs.existsSync(path.join(ROOT, parsed.localImage))) && parsed.imageUrl) {
        try {
          const imgRes = await fetch(parsed.imageUrl, { headers: HEADERS });
          if (imgRes.ok) {
            const buf = Buffer.from(await imgRes.arrayBuffer());
            const ext = path.extname(new URL(parsed.imageUrl).pathname) || '.webp';
            const fname = `${parsed.category}__${parsed.sku.toLowerCase()}${ext}`.replace(/[^a-z0-9._-]/gi, '_');
            const rel = `tools/miboxer-catalog/images/${fname}`;
            fs.writeFileSync(path.join(ROOT, rel), buf);
            parsed.localImage = rel;
          }
        } catch {}
      }

      console.log(`OK (${parsed.sku} · ${Object.keys(parsed.specs).length} specs)`);
      enriched24G.push(parsed);
      continue;
    }
  }

  const sku = extractSku(seedTitle);
  const explicit24GInTitle = /\b2[.,]4\s*g(?:hz)?\b/i.test(seedTitle) || /^(?:FUT0|FUTC|FUTT|FUTD|WL-)/i.test(sku);
  if (!explicit24GInTitle) {
    console.log('DROPPED (Unverified non-2.4GHz item)');
    dropped.push({ title: seedTitle, reason: 'No 2.4GHz confirmation in title or product page' });
    continue;
  }

  console.log(`KEPT FROM SEED (${sku || '2.4G'})`);
  enriched24G.push({
    sku: sku || '2.4G',
    title: seedTitle,
    cleanName: seedTitle.replace(new RegExp('^' + sku + '\\s*[-–—·:]?\\s*', 'i'), '').trim(),
    category: seed.category || '2.4ghz-lighting',
    productUrl: prodUrl || '',
    imageUrl: seed.imageUrl || '',
    localImage: seed.localImage || '',
    galleryUrls: seed.imageUrl ? [seed.imageUrl] : [],
    manualPdfUrl: '',
    supports24GHz: true,
    protocolLabel: '2.4GHz RF',
    capabilities: ['rgb_cct'],
    compatibleRemotes: [],
    keySpecs: { controlDistance: '30m' },
    specs: { Protocol: '2.4GHz RF', 'Control Distance': '30m' },
    features: [],
  });
}

fs.writeFileSync(OUT_FULL, JSON.stringify({ generatedAt: new Date().toISOString(), count: enriched24G.length, droppedCount: dropped.length, dropped, items: enriched24G }, null, 2) + '\n', 'utf8');
fs.writeFileSync(IN_CAT, JSON.stringify(enriched24G, null, 2) + '\n', 'utf8');

const uiCatalog = [];
let webpBytes = 0;

for (const item of enriched24G) {
  let thumb = '';
  const diskImg = item.localImage ? path.join(ROOT, item.localImage.replace(/\//g, path.sep)) : '';
  if (diskImg && fs.existsSync(diskImg)) {
    const buf = await sharp(diskImg)
      .resize(80, 80, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
      .webp({ quality: 40, effort: 6 })
      .toBuffer();
    webpBytes += buf.length;
    thumb = 'data:image/webp;base64,' + buf.toString('base64');
  }

  uiCatalog.push({
    id: item.sku.toLowerCase() + '-' + uiCatalog.length,
    sku: item.sku,
    cleanName: item.cleanName,
    title: item.title,
    category: item.category,
    productUrl: item.productUrl,
    manualPdfUrl: item.manualPdfUrl,
    imageUrl: item.imageUrl,
    thumb,
    protocolLabel: item.protocolLabel,
    capabilities: item.capabilities,
    compatibleRemotes: item.compatibleRemotes.slice(0, 8),
    keySpecs: item.keySpecs,
    specs: item.specs,
    features: item.features.slice(0, 6),
  });
}

const tsModule =
  '// Auto-generated 2.4GHz-only MiBoxer enriched catalog + offline WebP thumbnails\n' +
  'export interface EnrichedCatalogFixture {\n' +
  '  id: string;\n  sku: string;\n  cleanName: string;\n  title: string;\n  category: string;\n' +
  '  productUrl: string;\n  manualPdfUrl: string;\n  imageUrl: string;\n  thumb: string;\n' +
  '  protocolLabel: string;\n  capabilities: string[];\n  compatibleRemotes: string[];\n' +
  '  keySpecs: Record<string, string>;\n  specs: Record<string, string>;\n  features: string[];\n' +
  '}\n\n' +
  'export const ENRICHED_24GHZ_CATALOG: EnrichedCatalogFixture[] = ' + JSON.stringify(uiCatalog) + ';\n';

fs.writeFileSync(OUT_THUMBS, tsModule, 'utf8');
console.log(`\nDone! Saved ${enriched24G.length} verified 2.4GHz fixtures (${dropped.length} non-2.4GHz/junk items removed).`);
console.log(`Offline WebP payload: ${Math.round(webpBytes / 1024)} KB -> ${OUT_THUMBS}`);