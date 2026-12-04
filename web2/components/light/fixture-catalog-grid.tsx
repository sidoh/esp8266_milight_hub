import * as React from 'react';
import { useState, useMemo } from 'react';
import { ENRICHED_24GHZ_CATALOG, EnrichedCatalogFixture } from './offline-catalog-thumbs';
import {
  StudioLang,
  STUDIO_UI_TEXT,
  CATEGORY_ZH,
  SUBCATEGORY_ZH,
  CAPABILITY_LABELS,
  translateSpecKey,
} from './catalog-i18n';

export function stripCatalogHtml(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/&#0*38;|&amp;/gi, '&')
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function buildFallbackSvg(sku: string, name: string): string {
  const safeSku = sku.replace(/[&<>'"]/g, '').slice(0, 14);
  const safeName = name.replace(/[&<>'"]/g, '').slice(0, 26);
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">' +
    '<rect width="300" height="300" fill="#ffffff"/>' +
    '<rect x="90" y="74" width="120" height="84" rx="12" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>' +
    '<text x="150" y="122" text-anchor="middle" fill="#111827" font-family="system-ui,sans-serif" font-size="15" font-weight="800">' + safeSku + '</text>' +
    '<text x="150" y="194" text-anchor="middle" fill="#374151" font-family="system-ui,sans-serif" font-size="12" font-weight="500">' + safeName + '</text>' +
    '<text x="150" y="216" text-anchor="middle" fill="#dc2626" font-family="system-ui,sans-serif" font-size="11" font-weight="700">MiBoxer 2.4GHz</text>' +
    '</svg>';
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

export interface FixtureCatalogGridProps {
  lang?: StudioLang;
  fixtures?: any[];
  catalog?: any[];
  items?: any[];
  zones?: Array<{ zoneKey: string; label?: string; title?: string; remoteType?: string; groupId?: number }>;
  targetZoneKey?: string;
  selectedZoneKey?: string;
  onTargetZoneChange?: (zoneKey: string) => void;
  onSelectZone?: (zoneKey: string) => void;
  activeFixtureId?: string;
  assignedFixtureByZone?: Record<string, string>;
  onAssignFixture?: (fixture: any, zoneKey?: string) => void;
  onSelectFixture?: (fixture: any, zoneKey?: string) => void;
  t?: (key: string, fallback?: string) => string;
}

const CAP_ORDER = ['rgb_cct', 'rgbw', 'cct', 'rgb', 'dimmer', 'spi_ddp', 'sensor'];

export const FixtureCatalogGrid: React.FC<FixtureCatalogGridProps> = (props) => {
  const lang: StudioLang = props.lang || 'en';
  const ui = STUDIO_UI_TEXT[lang];
  const capLabels = CAPABILITY_LABELS[lang];

  const allFixtures: EnrichedCatalogFixture[] = useMemo(() => {
    return Array.isArray(ENRICHED_24GHZ_CATALOG) ? ENRICHED_24GHZ_CATALOG : [];
  }, []);

  const zones = useMemo(() => (Array.isArray(props.zones) ? props.zones : []), [props.zones]);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [capFilter, setCapFilter] = useState<string | null>(null);
  const [detailItem, setDetailItem] = useState<EnrichedCatalogFixture | null>(null);
  const detailModalRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (detailItem && detailModalRef.current) {
      detailModalRef.current.scrollTop = 0;
      detailModalRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [detailItem]);
  const [internalZoneKey, setInternalZoneKey] = useState<string>(() => zones[0]?.zoneKey ?? '');

  const effectiveZoneKey = props.targetZoneKey ?? props.selectedZoneKey ?? internalZoneKey ?? zones[0]?.zoneKey ?? '';
  const activeZoneObj = zones.find((z) => z.zoneKey === effectiveZoneKey);
  const activeZoneLabel = activeZoneObj
    ? stripCatalogHtml(activeZoneObj.label || activeZoneObj.title || activeZoneObj.zoneKey)
    : effectiveZoneKey;

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of allFixtures) {
      const c = f.category || 'Other';
      map.set(c, (map.get(c) || 0) + 1);
    }
    const order = [
      'Interior Lighting',
      'Outdoor Lighting',
      'LED Controllers',
      '230V Solutions',
      'Stair Lighting',
      'Sensors & RF Bridges',
    ];
    return Array.from(map.entries()).sort((a, b) => {
      const ia = order.indexOf(a[0]);
      const ib = order.indexOf(b[0]);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a[0].localeCompare(b[0]);
    });
  }, [allFixtures]);

  const getDisplayName = (f: EnrichedCatalogFixture) =>
    lang === 'zh-CN' ? f.cleanNameZh || f.cleanName : f.cleanName;

  const getCatLabel = (cat: string) => (lang === 'zh-CN' ? CATEGORY_ZH[cat] || cat : cat);
  const getSubCatLabel = (sub?: string) => (sub ? (lang === 'zh-CN' ? SUBCATEGORY_ZH[sub] || sub : sub) : '');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allFixtures.filter((f) => {
      if (category !== 'all' && f.category !== category) return false;
      if (capFilter && !f.capabilities.includes(capFilter)) return false;
      if (!q) return true;
      const hay = [
        f.sku,
        f.ean || '',
        f.cleanName,
        f.cleanNameZh || '',
        f.subCategory || '',
        f.protocolLabel,
        ...Object.values(f.keySpecs || {}),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allFixtures, category, capFilter, search]);

  const handleZoneChange = (nextKey: string) => {
    setInternalZoneKey(nextKey);
    props.onTargetZoneChange?.(nextKey);
    props.onSelectZone?.(nextKey);
  };

  const handleAssign = (fixture: EnrichedCatalogFixture) => {
    const payload = {
      ...fixture,
      defaultName: `${fixture.sku} · ${fixture.cleanName}`,
      defaultNameZh: `${fixture.sku} · ${fixture.cleanNameZh || fixture.cleanName}`,
      imageUrl: fixture.imageUrl || fixture.thumb,
      thumb: fixture.thumb,
    };
    if (props.onAssignFixture) {
      props.onAssignFixture(payload, effectiveZoneKey);
    } else if (props.onSelectFixture) {
      props.onSelectFixture(payload, effectiveZoneKey);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Filter & Target Zone Bar */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e5e7eb',
          borderRadius: '12px',
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px', alignItems: 'center', borderBottom: '1px solid #f3f4f6', paddingBottom: '12px' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#6b7280', marginRight: '4px' }}>
            {ui.chooseCategory}
          </span>
          <button
            type="button"
            onClick={() => setCategory('all')}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              border: category === 'all' ? '1px solid #111827' : '1px solid #e5e7eb',
              backgroundColor: category === 'all' ? '#111827' : '#ffffff',
              color: category === 'all' ? '#ffffff' : '#374151',
            }}
          >
            {ui.all24Ghz} ({allFixtures.length})
          </button>
          {categoryCounts.map(([catName, count]) => {
            const active = category === catName;
            return (
              <button
                key={catName}
                type="button"
                onClick={() => setCategory(catName)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: active ? '1px solid #dc2626' : '1px solid #e5e7eb',
                  backgroundColor: active ? '#dc2626' : '#f9fafb',
                  color: active ? '#ffffff' : '#1f2937',
                }}
              >
                {getCatLabel(catName)} ({count})
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
            placeholder={ui.searchPlaceholder}
            style={{
              flex: '1 1 280px',
              padding: '9px 13px',
              borderRadius: '8px',
              border: '1px solid #d1d5db',
              backgroundColor: '#f9fafb',
              color: '#111827',
              fontSize: '0.85rem',
            }}
          />

          {zones.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#eff6ff', padding: '5px 10px', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1e40af' }}>{ui.targetZone}</span>
              <select
                value={effectiveZoneKey}
                onChange={(e) => handleZoneChange(e.currentTarget.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid #93c5fd',
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                }}
              >
                {zones.map((z) => {
                  const base = stripCatalogHtml(z.title || z.label || z.zoneKey);
                  const suffix = z.remoteType ? ' (' + z.remoteType + ' · Ch ' + String(z.groupId ?? 1) + ')' : '';
                  return (
                    <option key={z.zoneKey} value={z.zoneKey}>
                      {base + suffix}
                    </option>
                  );
                })}
              </select>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            {CAP_ORDER.map((capId) => {
              const active = capFilter === capId;
              return (
                <button
                  key={capId}
                  type="button"
                  onClick={() => setCapFilter(active ? null : capId)}
                  style={{
                    padding: '4px 11px',
                    borderRadius: '999px',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: active ? '1px solid #111827' : '1px solid #d1d5db',
                    backgroundColor: active ? '#111827' : '#ffffff',
                    color: active ? '#ffffff' : '#4b5563',
                  }}
                >
                  {capLabels[capId] || capId}
                </button>
              );
            })}
          </div>
          <span style={{ fontSize: '0.78rem', color: '#6b7280', fontWeight: 600 }}>
            {ui.showingCount.replace('{shown}', String(filtered.length)).replace('{total}', String(allFixtures.length))}
          </span>
        </div>
      </div>

      {/* miboxer.eu Clean Product Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(234px, 1fr))',
          gap: '16px',
        }}
      >
        {filtered.map((fixture) => {
          const dispName = getDisplayName(fixture);
          const assignedForZone = effectiveZoneKey && props.assignedFixtureByZone?.[effectiveZoneKey];
          const isAssigned =
            props.activeFixtureId === fixture.id ||
            assignedForZone === fixture.id ||
            assignedForZone === fixture.sku;

          const svgFallback = buildFallbackSvg(fixture.sku, dispName);
          const offlineSrc = fixture.thumb || svgFallback;
          const primarySrc = fixture.imageUrl || offlineSrc;

          const specLine = [
            fixture.keySpecs?.power,
            fixture.keySpecs?.voltage,
            fixture.keySpecs?.flux,
            fixture.keySpecs?.ipRate,
          ].filter(Boolean);

          return (
            <article
              key={fixture.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                backgroundColor: '#ffffff',
                border: isAssigned ? '2px solid #16a34a' : '1px solid #e5e7eb',
                borderRadius: '10px',
                overflow: 'hidden',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
              }}
            >
              <div>
                <div
                  onClick={() => setDetailItem(fixture)}
                  style={{
                    position: 'relative',
                    aspectRatio: '1 / 1',
                    backgroundColor: '#ffffff',
                    padding: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderBottom: '1px solid #f3f4f6',
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      top: '10px',
                      left: '10px',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      color: '#ffffff',
                      backgroundColor: '#dc2626',
                      borderRadius: '5px',
                      padding: '2px 8px',
                    }}
                  >
                    {fixture.sku}
                  </span>

                  <span
                    style={{
                      position: 'absolute',
                      top: '10px',
                      right: '10px',
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      color: '#334155',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '5px',
                      padding: '2px 6px',
                    }}
                  >
                    2.4GHz
                  </span>

                  <img
                    src={primarySrc}
                    alt={fixture.sku + ' · ' + dispName}
                    loading="lazy"
                    onError={(e) => {
                      const cur = e.currentTarget.src;
                      if (cur !== offlineSrc) e.currentTarget.src = offlineSrc;
                      else if (cur !== svgFallback) e.currentTarget.src = svgFallback;
                    }}
                    style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                  />
                </div>

                <div style={{ padding: '12px 14px 8px' }}>
                  {fixture.subCategory && (
                    <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#6b7280', marginBottom: '2px' }}>
                      {getSubCatLabel(fixture.subCategory)}
                    </div>
                  )}

                  <div
                    onClick={() => setDetailItem(fixture)}
                    style={{
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      color: '#111827',
                      lineHeight: 1.38,
                      minHeight: '2.4em',
                      cursor: 'pointer',
                    }}
                  >
                    {dispName}
                  </div>

                  {specLine.length > 0 && (
                    <div style={{ marginTop: '6px', fontSize: '0.73rem', color: '#475569', fontWeight: 600 }}>
                      {specLine.slice(0, 3).join(' · ')}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '8px' }}>
                    {fixture.capabilities.map((cap) => (
                      <span
                        key={cap}
                        style={{
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: '4px',
                          backgroundColor: '#f1f5f9',
                          color: '#334155',
                        }}
                      >
                        {capLabels[cap] || cap.toUpperCase()}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '6px', padding: '8px 14px 14px' }}>
                <button
                  type="button"
                  onClick={() => setDetailItem(fixture)}
                  style={{
                    padding: '7px 10px',
                    borderRadius: '6px',
                    border: '1px solid #d1d5db',
                    backgroundColor: '#ffffff',
                    color: '#1f2937',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {ui.specBtn}
                </button>
                <button
                  type="button"
                  onClick={() => handleAssign(fixture)}
                  style={{
                    flex: 1,
                    padding: '7px 10px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: isAssigned ? '#16a34a' : '#0f172a',
                    color: '#ffffff',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {isAssigned ? ui.assignedBtn : ui.assignBtn}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Bilingual Technical Specification Modal */}
      {detailItem && (
        <div ref={detailModalRef}
          onClick={() => setDetailItem(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(15, 23, 42, 0.62)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '740px',
              width: '100%',
              maxHeight: '88vh',
              overflowY: 'auto',
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '24px',
              color: '#111827',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.28)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', borderBottom: '1px solid #e5e7eb', paddingBottom: '14px' }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: '#6b7280', fontWeight: 600, marginBottom: '4px' }}>
                  {getCatLabel(detailItem.category)}
                  {detailItem.subCategory ? ` / ${getSubCatLabel(detailItem.subCategory)}` : ''}
                </div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#111827' }}>
                  {getDisplayName(detailItem)}
                </h3>
                <div style={{ fontSize: '0.82rem', color: '#374151', marginTop: '4px' }}>
                  <strong>{ui.productCode}:</strong> {detailItem.sku}
                  {detailItem.ean ? `  ·  EAN: ${detailItem.ean}` : ''}
                  {`  ·  ${detailItem.protocolLabel}`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                style={{ border: '1px solid #d1d5db', background: '#fff', borderRadius: '6px', padding: '6px 10px', cursor: 'pointer', fontWeight: 700 }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '20px', marginTop: '18px' }}>
              <div style={{ border: '1px solid #f3f4f6', borderRadius: '8px', padding: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' }}>
                <img
                  src={detailItem.imageUrl || detailItem.thumb || buildFallbackSvg(detailItem.sku, getDisplayName(detailItem))}
                  alt={getDisplayName(detailItem)}
                  onError={(e) => {
                    const fb = detailItem.thumb || buildFallbackSvg(detailItem.sku, getDisplayName(detailItem));
                    if (e.currentTarget.src !== fb) e.currentTarget.src = fb;
                  }}
                  style={{ maxWidth: '220px', maxHeight: '220px', objectFit: 'contain' }}
                />
              </div>

              <div>
                <strong style={{ fontSize: '0.88rem', color: '#111827' }}>{ui.keyFeatures}</strong>
                {detailItem.features && detailItem.features.length > 0 ? (
                  <ul style={{ margin: '8px 0 0', paddingLeft: '18px', fontSize: '0.82rem', color: '#4b5563', lineHeight: 1.5 }}>
                    {detailItem.features.map((feat, i) => (
                      <li key={i}>{feat}</li>
                    ))}
                  </ul>
                ) : (
                  <p style={{ fontSize: '0.82rem', color: '#6b7280', marginTop: '6px' }}>{ui.defaultFeatureDesc}</p>
                )}
              </div>
            </div>

            {detailItem.specs && Object.keys(detailItem.specs).length > 0 && (
              <div style={{ marginTop: '20px' }}>
                <strong style={{ fontSize: '0.92rem', color: '#111827' }}>
                  {detailItem.sku} — {ui.specTableTitle}
                </strong>
                <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '8px', fontSize: '0.82rem', border: '1px solid #e5e7eb' }}>
                  <tbody>
                    {Object.entries(detailItem.specs).map(([k, v], idx) => (
                      <tr key={k} style={{ backgroundColor: idx % 2 === 0 ? '#f9fafb' : '#ffffff', borderBottom: '1px solid #e5e7eb' }}>
                        <td style={{ padding: '8px 12px', fontWeight: 700, color: '#374151', width: '38%' }}>
                          {translateSpecKey(k, lang)}
                        </td>
                        <td style={{ padding: '8px 12px', color: '#111827' }}>{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginTop: '20px', paddingTop: '14px', borderTop: '1px solid #e5e7eb' }}>
              <div style={{ display: 'flex', gap: '14px' }}>
                {detailItem.productUrl && (
                  <a href={detailItem.productUrl} target="_blank" rel="noreferrer" style={{ fontSize: '0.82rem', color: '#dc2626', fontWeight: 700, textDecoration: 'none' }}>
                    {ui.openEuSite}
                  </a>
                )}
                {detailItem.manualPdfUrl && (
                  <a href={detailItem.manualPdfUrl} target="_blank" rel="noreferrer" style={{ fontSize: '0.82rem', color: '#2563eb', fontWeight: 700, textDecoration: 'none' }}>
                    {ui.downloadPdf}
                  </a>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  handleAssign(detailItem);
                  setDetailItem(null);
                }}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#dc2626',
                  color: '#ffffff',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {ui.assignModalCta.replace('{sku}', detailItem.sku).replace('{zone}', activeZoneLabel || 'Zone')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FixtureCatalogGrid;