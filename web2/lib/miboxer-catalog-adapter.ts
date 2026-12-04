import rawCatalog from '../../tools/miboxer-catalog/catalog.json';
import type {
  CatalogFixture,
  FixtureCategory,
  LightCapability,
  ProtocolEngineType,
  RemoteTypeId,
} from './fixture-catalog';

function stripCatalogHtml(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function buildFixtureDataUri(label: string, skuOrId: string, capLabel: string): string {
  const safeTitle = stripCatalogHtml(label || 'MiBoxer Fixture').slice(0, 26).replace(/[&<>]/g, '');
  const safeSub = stripCatalogHtml(capLabel || skuOrId || '2.4GHz').slice(0, 18).replace(/[&<>]/g, '');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect width="320" height="200" rx="14" fill="#1e293b"/><circle cx="160" cy="76" r="32" fill="#fbbf24" fill-opacity="0.2" stroke="#fbbf24" stroke-width="2"/><text x="160" y="142" text-anchor="middle" fill="#f8fafc" font-family="Arial,sans-serif" font-size="14" font-weight="700">' + safeTitle + '</text><text x="160" y="166" text-anchor="middle" fill="#38bdf8" font-family="Arial,sans-serif" font-size="12">' + safeSub + '</text></svg>';
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

export interface RawCatalogEntry {
  id?: string;
  sku?: string;
  model?: string;
  name?: string;
  title?: string;
  category?: string;
  section?: string;
  image?: string;
  imagePath?: string;
  image_url?: string;
  thumbnail?: string;
  capabilities?: string[];
  features?: string[];
  protocol?: string;
  protocols?: string[];
  remotes?: string[];
  wattage?: string;
  power?: string;
  voltage?: string;
  notes?: string;
  description?: string;
}

const VALID_CAPABILITIES = new Set<LightCapability>(['rgb', 'cct', 'rgbw', 'rgb_cct', 'dimmer']);
const VALID_ENGINES = new Set<ProtocolEngineType>([
  'rgbw', 'cct', 'rgb_cct', 'rgb', 'fut089', 'fut091', 'fut020', 'fut100', 'fut021', 'fut093', 'fut090',
]);
const VALID_REMOTES = new Set<RemoteTypeId>([
  'fut096', 'fut095', 'fut007', 'fut092', 'fut098', 'fut089', 'v2_cct', 'fut020', 'fut100', 'fut021', 'fut022', 'fut093', 'fut090',
]);

function extractRawEntries(input: unknown): RawCatalogEntry[] {
  if (Array.isArray(input)) return input as RawCatalogEntry[];
  if (input && typeof input === 'object') {
    const obj = input as Record<string, unknown>;
    for (const key of ['fixtures', 'items', 'products', 'catalog', 'entries']) {
      if (Array.isArray(obj[key])) return obj[key] as RawCatalogEntry[];
    }
  }
  return [];
}

function slugifyId(text: string, fallbackIndex: number): string {
  const cleaned = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned || `miboxer-fixture-${fallbackIndex + 1}`;
}

function extractSku(entry: RawCatalogEntry, combinedText: string, fallbackIndex: number): string {
  const explicit = (entry.sku || entry.model || entry.id || '').trim();
  if (explicit) {
    const skuMatch = explicit.toUpperCase().match(/\b(FUT[A-Z0-9-]+|B[0-9A-Z-]+|DL-[A-Z0-9-]+|D[0-9A-Z-]+)\b/);
    return skuMatch ? skuMatch[1] : explicit.toUpperCase();
  }
  const textMatch = combinedText.toUpperCase().match(/\b(FUT[A-Z0-9-]+)\b/);
  return textMatch ? textMatch[1] : `FIXTURE-${fallbackIndex + 1}`;
}

export function normalizeCatalogImagePath(rawPath?: string, sku?: string): string {
  const trimmed = (rawPath || '').trim();
  if (trimmed) {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
      return trimmed;
    }
    const normalizedSlashes = trimmed.replace(/\\/g, '/').replace(/^\.\//, '');
    if (normalizedSlashes.startsWith('/miboxer-catalog/')) return normalizedSlashes;
    if (normalizedSlashes.startsWith('miboxer-catalog/')) return `/${normalizedSlashes}`;
    const baseName = normalizedSlashes.split('/').pop() || normalizedSlashes;
    return `${baseName}`;
  }
  if (sku) {
    const slugSku = sku.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return `household-lighting__${slugSku}.jpg`;
  }
  return '';
}

export function inferFixtureCategory(
  categoryRaw: string | undefined,
  combinedText: string,
  imagePath: string
): FixtureCategory {
  const source = `${categoryRaw || ''} ${combinedText} ${imagePath}`.toLowerCase();
  if (
    source.includes('outdoor') || source.includes('garden') || source.includes('flood') ||
    source.includes('underwater') || source.includes('underground') || source.includes('pool') ||
    source.includes('wall-washer') || source.includes('futc') || source.includes('futt')
  ) return 'outdoor-garden-flood';
  if (source.includes('magnetic') || source.includes('grille') || source.includes('rail') || source.includes('track')) {
    return 'magnetic-track-grille';
  }
  if (source.includes('downlight') || source.includes('spotlight') || source.includes('gu10') || source.includes('mr16') || source.includes('panel')) {
    return 'downlights-spotlights';
  }
  if (source.includes('driver') || source.includes('controller') || source.includes('power') || source.includes('dali') || source.includes('dmx') || source.includes('repeater')) {
    return 'controllers-drivers';
  }
  if (source.includes('bulb') || source.includes('candle') || source.includes('e14') || source.includes('e27') || source.includes('indoor')) {
    return 'indoor-bulbs';
  }
  return 'other';
}

export function inferCapabilitiesAndProtocols(
  entry: RawCatalogEntry,
  combinedText: string
): {
  capabilities: LightCapability[];
  supportedEngines: ProtocolEngineType[];
  recommendedRemotes: RemoteTypeId[];
} {
  const lower = combinedText.toLowerCase();
  const caps = new Set<LightCapability>();
  const engines = new Set<ProtocolEngineType>();
  const remotes = new Set<RemoteTypeId>();

  for (const rawCap of [...(entry.capabilities || []), ...(entry.features || [])]) {
    const token = rawCap.trim().toLowerCase().replace(/[\s+-]+/g, '_');
    if (token === 'rgb_cct' || token === 'rgbcct') caps.add('rgb_cct');
    else if (VALID_CAPABILITIES.has(token as LightCapability)) caps.add(token as LightCapability);
  }

  if (lower.includes('rgb+cct') || lower.includes('rgb-cct') || lower.includes('rgb cct')) {
    caps.add('rgb_cct');
    engines.add('rgb_cct'); engines.add('fut089'); engines.add('fut090'); engines.add('fut100');
    remotes.add('fut092'); remotes.add('fut089'); remotes.add('fut090');
  }
  if (lower.includes('rgbw')) {
    caps.add('rgbw'); engines.add('rgbw'); remotes.add('fut096'); remotes.add('fut095');
  }
  if (lower.includes('dual white') || lower.includes('dual-white') || lower.includes('cct') || lower.includes('color temperature')) {
    caps.add('cct'); engines.add('cct'); engines.add('fut091'); engines.add('fut093');
    remotes.add('fut007'); remotes.add('v2_cct'); remotes.add('fut093');
  }
  if (/\brgb\b/.test(lower) && !lower.includes('rgb+cct') && !lower.includes('rgbw')) {
    caps.add('rgb'); engines.add('rgb'); remotes.add('fut098');
  }
  if (lower.includes('single color') || lower.includes('dimmer') || lower.includes('0-1-10v')) {
    caps.add('dimmer'); engines.add('fut021'); remotes.add('fut021');
  }

  for (const rawProto of [...(entry.protocols || []), ...(entry.protocol ? [entry.protocol] : [])]) {
    const p = rawProto.trim().toLowerCase();
    if (VALID_ENGINES.has(p as ProtocolEngineType)) engines.add(p as ProtocolEngineType);
    if (VALID_REMOTES.has(p as RemoteTypeId)) remotes.add(p as RemoteTypeId);
  }

  for (const rawRemote of entry.remotes || []) {
    const r = rawRemote.trim().toLowerCase();
    if (VALID_REMOTES.has(r as RemoteTypeId)) {
      remotes.add(r as RemoteTypeId);
      if (VALID_ENGINES.has(r as ProtocolEngineType)) engines.add(r as ProtocolEngineType);
    }
  }

  if (caps.size === 0) caps.add('rgb_cct');
  if (engines.size === 0) {
    if (caps.has('rgb_cct')) { engines.add('rgb_cct'); engines.add('fut090'); }
    else if (caps.has('rgbw')) engines.add('rgbw');
    else if (caps.has('cct')) { engines.add('cct'); engines.add('fut093'); }
    else if (caps.has('rgb')) engines.add('rgb');
    else engines.add('fut021');
  }

  return {
    capabilities: Array.from(caps),
    supportedEngines: Array.from(engines),
    recommendedRemotes: Array.from(remotes),
  };
}

export function adaptCatalogFixtures(sourceData: unknown = rawCatalog): CatalogFixture[] {
  const entries = extractRawEntries(sourceData);
  return entries.map((entry, index) => {
    const defaultName = (entry.name || entry.title || entry.sku || entry.model || `MiBoxer Fixture ${index + 1}`).trim();
    const combinedText = [
      entry.id, entry.sku, entry.model, entry.name, entry.title, entry.category,
      entry.section, entry.wattage, entry.power, entry.voltage, entry.notes, entry.description,
    ].filter(Boolean).join(' ');

    const sku = extractSku(entry, combinedText, index);
    const id = slugifyId(entry.id || sku || defaultName, index);
    const rawImage = entry.imagePath || entry.image || entry.image_url || entry.thumbnail;
    const imagePath = normalizeCatalogImagePath(rawImage, sku);
    const category = inferFixtureCategory(entry.category || entry.section, combinedText, imagePath);
    const { capabilities, supportedEngines, recommendedRemotes } = inferCapabilitiesAndProtocols(entry, combinedText);
    const wattageMatch = combinedText.match(/\b(\d+(?:\.\d+)?\s*W)\b/i);
    const voltageMatch = combinedText.match(/\b((?:AC|DC)\s*\d+(?:-\d+)?V(?:-\d+V)?)\b/i);

    return {
      id,
      sku,
      nameKey: `catalog.fixtures.${id}.name`,
      defaultName,
      category,
      imagePath,
      capabilities,
      supportedEngines,
      recommendedRemotes,
      wattage: (entry.wattage || entry.power || wattageMatch?.[1])?.trim(),
      voltage: (entry.voltage || voltageMatch?.[1])?.trim(),
      notes: (entry.notes || entry.description)?.trim(),
    };
  });
}

export const MIBOXER_CATALOG_FIXTURES: CatalogFixture[] = adaptCatalogFixtures(rawCatalog);

export function findCatalogFixtureById(
  fixtureId?: string,
  fixtures: CatalogFixture[] = MIBOXER_CATALOG_FIXTURES
): CatalogFixture | undefined {
  if (!fixtureId) return undefined;
  const target = fixtureId.trim().toLowerCase();
  return fixtures.find((item) => item.id.toLowerCase() === target || item.sku.toLowerCase() === target);
}

