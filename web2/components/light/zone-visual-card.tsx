import * as React from 'react';
import { ENRICHED_24GHZ_CATALOG } from './offline-catalog-thumbs';
import { StudioLang, STUDIO_UI_TEXT, CAPABILITY_LABELS } from './catalog-i18n';

function cleanText(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v
    .replace(/&#0*38;|&amp;/gi, '&')
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ZoneVisualCardProps {
  zone?: any;
  snapshot?: any;
  fixture?: any;
  assignedFixture?: any;
  selected?: boolean;
  isSelected?: boolean;
  lang?: StudioLang;
  onSelect?: () => void;
  onAssignClick?: () => void;
  onOpenCatalog?: () => void;
  onTogglePower?: (nextState: boolean) => void;
  [key: string]: any;
}

export const ZoneVisualCard: React.FC<ZoneVisualCardProps> = (props) => {
  const lang: StudioLang = props.lang || 'en';
  const ui = STUDIO_UI_TEXT[lang];
  const capMap = CAPABILITY_LABELS[lang];

  const snap = props.snapshot || props.zone || {};
  const rawAssn = props.assignedFixture || props.fixture || snap.assignedFixture || null;

  // Match rich catalog entry by SKU or ID so we always show the crisp product render & capabilities
  const matchedCatalog = React.useMemo(() => {
    const targetSku = cleanText(rawAssn?.sku || rawAssn?.fixtureId || snap?.fixtureSku || '').toUpperCase();
    const targetId = cleanText(rawAssn?.id || rawAssn?.fixtureId || '');
    if (!targetSku && !targetId) return null;
    return (
      ENRICHED_24GHZ_CATALOG.find(
        (c) =>
          (targetId && c.id === targetId) ||
          (targetSku && c.sku.toUpperCase() === targetSku) ||
          (targetId && targetId.toUpperCase().startsWith(c.sku.toUpperCase() + '-'))
      ) || null
    );
  }, [rawAssn, snap]);

  const isSelected = Boolean(props.selected ?? props.isSelected);
  const isOn = snap.isOn !== undefined ? Boolean(snap.isOn) : cleanText(snap.state || 'ON').toUpperCase() !== 'OFF';
  const brightness = typeof snap.brightness === 'number' ? Math.round(snap.brightness) : typeof snap.level === 'number' ? Math.round(snap.level) : null;
  const colorTempMireds = typeof snap.colorTemp === 'number' ? snap.colorTemp : typeof snap.kelvin === 'number' ? snap.kelvin : null;
  const kelvin = colorTempMireds && colorTempMireds >= 150 && colorTempMireds <= 500
    ? Math.round(1000000 / colorTempMireds / 50) * 50
    : colorTempMireds;

  const zoneTitle = cleanText(snap.alias || snap.zoneLabel || snap.title || snap.label || `Zone ${snap.groupId ?? 1}`);
  const protoMeta = [
    cleanText(snap.remoteType || snap.deviceType || ''),
    snap.deviceId !== undefined ? (typeof snap.deviceId === 'number' ? '0x' + snap.deviceId.toString(16).toUpperCase().padStart(4, '0') : cleanText(String(snap.deviceId))) : '',
    snap.groupId !== undefined ? `Ch ${snap.groupId}` : '',
  ].filter(Boolean).join(' · ');

  const fixtureTitle = matchedCatalog
    ? `${matchedCatalog.sku} · ${lang === 'zh-CN' ? matchedCatalog.cleanNameZh || matchedCatalog.cleanName : matchedCatalog.cleanName}`
    : cleanText(rawAssn?.fixtureName || rawAssn?.defaultName || rawAssn?.title || '');

  const thumbSrc = matchedCatalog?.imageUrl || matchedCatalog?.thumb || rawAssn?.imageUrl || rawAssn?.thumb || '';
  const caps: string[] = matchedCatalog?.capabilities || rawAssn?.capabilities || [];

  const glowColor = snap.cssColor || snap.hexColor || (isOn ? '#fef3c7' : '#f1f5f9');
  const accentBorder = isSelected ? '2px solid #2563eb' : isOn ? '1px solid #fcd34d' : '1px solid #e2e8f0';

  const handleAssignBtn = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (props.onAssignClick) props.onAssignClick();
    else if (props.onOpenCatalog) props.onOpenCatalog();
    else if (props.onSelect) props.onSelect();
  };

  return (
    <div
      onClick={() => props.onSelect?.()}
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '16px',
        borderRadius: '14px',
        backgroundColor: '#ffffff',
        border: accentBorder,
        boxShadow: isSelected
          ? '0 8px 20px rgba(37, 99, 235, 0.14)'
          : '0 2px 8px rgba(15, 23, 42, 0.06)',
        cursor: 'pointer',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Subtle Top Ambient Light Strip */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '5px',
          background: isOn
            ? `linear-gradient(90deg, ${glowColor}, #fbbf24, #38bdf8)`
            : '#cbd5e1',
        }}
      />

      {/* Header Row: Fixture Thumbnail + Zone Name + ON/OFF Pill */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginTop: '2px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '12px',
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px',
              flexShrink: 0,
            }}
          >
            {thumbSrc ? (
              <img
                src={thumbSrc}
                alt={fixtureTitle || zoneTitle}
                onError={(e) => {
                  if (matchedCatalog?.thumb && e.currentTarget.src !== matchedCatalog.thumb) {
                    e.currentTarget.src = matchedCatalog.thumb;
                  }
                }}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            ) : (
              <span style={{ fontSize: '1.35rem' }}>💡</span>
            )}
          </div>

          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.98rem', fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {zoneTitle}
            </div>
            <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#64748b', marginTop: '2px' }}>
              {protoMeta || '2.4GHz Zone'}
            </div>
          </div>
        </div>

        <span
          onClick={(e) => {
            if (props.onTogglePower) {
              e.stopPropagation();
              props.onTogglePower(!isOn);
            }
          }}
          style={{
            padding: '4px 11px',
            borderRadius: '999px',
            fontSize: '0.73rem',
            fontWeight: 800,
            backgroundColor: isOn ? '#dcfce7' : '#f1f5f9',
            color: isOn ? '#15803d' : '#64748b',
            border: isOn ? '1px solid #86efac' : '1px solid #cbd5e1',
            flexShrink: 0,
          }}
        >
          {isOn ? ui.powerOn : ui.powerOff}
        </span>
      </div>

      {/* Assigned Light Model & Capability Chips */}
      <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '9px 11px' }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: fixtureTitle ? '#1e293b' : '#94a3b8', lineHeight: 1.35 }}>
          {fixtureTitle || ui.unassignedFixture}
        </div>
        {caps.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
            {caps.slice(0, 3).map((c) => (
              <span
                key={c}
                style={{
                  fontSize: '0.64rem',
                  fontWeight: 700,
                  padding: '1px 6px',
                  borderRadius: '4px',
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                }}
              >
                {capMap[c] || c.toUpperCase()}
              </span>
            ))}
            {matchedCatalog?.keySpecs?.power && (
              <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', backgroundColor: '#f1f5f9', color: '#475569' }}>
                {matchedCatalog.keySpecs.power}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Live Brightness Bar + Color Temp + Assign Button */}
      <div>
        {brightness !== null && (
          <div style={{ marginBottom: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
              <span>{ui.brightness}: {brightness}%</span>
              {kelvin ? <span>{kelvin}K</span> : snap.mode !== undefined ? <span>Mode {snap.mode}</span> : null}
            </div>
            <div style={{ height: '6px', borderRadius: '999px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${Math.max(0, Math.min(100, brightness))}%`,
                  height: '100%',
                  borderRadius: '999px',
                  background: isOn ? 'linear-gradient(90deg, #f59e0b, #38bdf8)' : '#94a3b8',
                }}
              />
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleAssignBtn}
          style={{
            width: '100%',
            padding: '7px 12px',
            borderRadius: '8px',
            border: fixtureTitle ? '1px solid #cbd5e1' : 'none',
            backgroundColor: fixtureTitle ? '#ffffff' : '#dc2626',
            color: fixtureTitle ? '#0f172a' : '#ffffff',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {fixtureTitle ? ui.changeLight : ui.assignLight}
        </button>
      </div>
    </div>
  );
};

export default ZoneVisualCard;