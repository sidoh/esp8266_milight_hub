import React, { useEffect, useMemo, useState } from 'react';
import type { CatalogFixture, ProtocolEngineType, RemoteTypeId, ZoneVisualAssignment } from '../../lib/fixture-catalog';
import { MIBOXER_CATALOG_FIXTURES } from '../../lib/miboxer-catalog-adapter';
import { normalizeZoneKey } from '../../hooks/use-zone-visual-cards';
import { upsertZoneAssignment, type ZoneAssignmentsMap } from '../../lib/zone-assignment-storage';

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
  const safeTitle = stripCatalogHtml(label || 'MiBoxer Fixture').slice(0, 26).replace(/[&<>"']/g, '');
  const safeSub = stripCatalogHtml(capLabel || skuOrId || '2.4GHz').slice(0, 18).replace(/[&<>"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs><rect width="320" height="200" rx="14" fill="url(#bg)"/><circle cx="160" cy="74" r="34" fill="#f59e0b" fill-opacity="0.18" stroke="#fbbf24" stroke-width="2"/><path d="M148 84a16 16 0 1 1 24 0c-3 4-5 8-5 12h-14c0-4-2-8-5-12z" fill="#fde68a"/><rect x="152" y="100" width="16" height="8" rx="2" fill="#94a3b8"/><text x="160" y="142" text-anchor="middle" fill="#f8fafc" font-family="Arial,sans-serif" font-size="14" font-weight="700">${safeTitle}</text><text x="160" y="166" text-anchor="middle" fill="#38bdf8" font-family="Arial,sans-serif" font-size="12">${safeSub}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

export interface ZoneBridgeDraft {
  fixtureId: string;
  remoteType: RemoteTypeId;
  protocolEngine: ProtocolEngineType;
  deviceId: string;
  groupId: number;
  customZoneLabel: string;
  roomName: string;
}

export interface ZoneBridgeWizardProps {
  fixtures?: CatalogFixture[];
  initialFixtureId?: string;
  initialZoneKey?: string;
  initialDeviceId?: string;
  initialRemoteType?: RemoteTypeId;
  initialGroupId?: number;
  existingAssignments?: ZoneAssignmentsMap;
  onComplete?: (result: { zoneKey: string; assignment: ZoneVisualAssignment; draft: ZoneBridgeDraft; updatedAssignments: ZoneAssignmentsMap }) => void;
  onSendTestCommand?: (draft: ZoneBridgeDraft, command: 'ON' | 'OFF' | 'PAIR' | 'UNPAIR') => Promise<void> | void;
  onCancel?: () => void;
}

const REMOTE_OPTIONS: Array<{ id: RemoteTypeId; label: string; engine: ProtocolEngineType; maxChannel: number}> = [
  { id: 'fut090', label: stripCatalogHtml('FUT090 (99-Ch LCD / 11-byte)'), engine: 'fut090', maxChannel: 99 },
  { id: 'fut100', label: stripCatalogHtml('FUT100 (99-Zone V2)'), engine: 'fut100', maxChannel: 99 },
  { id: 'fut089', label: stripCatalogHtml('FUT089 / B8 (8-Zone RGB+CCT)'), engine: 'fut089', maxChannel: 8 },
  { id: 'fut092', label: stripCatalogHtml('FUT092 (4-Zone RGB+CCT)'), engine: 'rgb_cct', maxChannel: 4 },
  { id: 'fut093', label: stripCatalogHtml('FUT093 (Scene CCT)'), engine: 'fut093', maxChannel: 4 },
  { id: 'v2_cct', label: stripCatalogHtml('V2 CCT (4-Zone Dual White)'), engine: 'fut091', maxChannel: 4 },
  { id: 'fut007', label: stripCatalogHtml('FUT007 (CCT)'), engine: 'cct', maxChannel: 4 },
  { id: 'fut096', label: stripCatalogHtml('FUT096 (RGBW)'), engine: 'rgbw', maxChannel: 4 },
  { id: 'fut095', label: stripCatalogHtml('FUT095 (RGBW)'), engine: 'rgbw', maxChannel: 4 },
  { id: 'fut098', label: stripCatalogHtml('FUT098 (RGB)'), engine: 'rgb', maxChannel: 4 },
  { id: 'fut020', label: stripCatalogHtml('FUT020'), engine: 'fut020', maxChannel: 4 },
  { id: 'fut021', label: stripCatalogHtml('FUT021 (Split-Arc)'), engine: 'fut021', maxChannel: 4 },
  { id: 'fut022', label: stripCatalogHtml('FUT022 (Split-Arc)'), engine: 'fut021', maxChannel: 4 },
];

function normalizeHexDeviceId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '0x1234';
  if (/^0x[0-9a-f]+$/i.test(trimmed)) return `0x${trimmed.slice(2).toLowerCase()}`;
  if (/^\d+$/.test(trimmed)) return `0x${Number(trimmed).toString(16)}`;
  return trimmed.toLowerCase();
}

export const ZoneBridgeWizard: React.FC<ZoneBridgeWizardProps> = ({
  fixtures = MIBOXER_CATALOG_FIXTURES,
  initialFixtureId,
  initialZoneKey,
  initialDeviceId = '0x1234',
  initialRemoteType,
  initialGroupId = 1,
  existingAssignments = {},
  onComplete,
  onSendTestCommand,
  onCancel,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fixtureSearch, setFixtureSearch] = useState('');

  const defaultFixture = useMemo(() => {
    if (initialFixtureId) {
      return (
        fixtures.find((f) => f.id.toLowerCase() === initialFixtureId.toLowerCase() || f.sku.toLowerCase() === initialFixtureId.toLowerCase()) ||
        fixtures[0]
      );
    }
    return fixtures[0];
  }, [fixtures, initialFixtureId]);

  const [selectedFixtureId, setSelectedFixtureId] = useState<string>(defaultFixture?.id || '');
  const selectedFixture = useMemo(
    () => fixtures.find((f) => f.id === selectedFixtureId) || defaultFixture,
    [fixtures, selectedFixtureId, defaultFixture]
  );

  const [remoteType, setRemoteType] = useState<RemoteTypeId>(initialRemoteType || selectedFixture?.recommendedRemotes?.[0] || 'fut092');
  const [deviceId, setDeviceId] = useState<string>(initialDeviceId);
  const [groupId, setGroupId] = useState<number>(initialGroupId);
  const [customZoneLabel, setCustomZoneLabel] = useState<string>('');
  const [roomName, setRoomName] = useState<string>('');
  const [busyCommand, setBusyCommand] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (selectedFixture?.recommendedRemotes?.length && !initialRemoteType) setRemoteType(selectedFixture.recommendedRemotes[0]);
    if (selectedFixture && !customZoneLabel) setCustomZoneLabel(selectedFixture.defaultName);
  }, [selectedFixture, initialRemoteType]);

  const activeRemoteMeta = useMemo(() => REMOTE_OPTIONS.find((r) => r.id === remoteType) || REMOTE_OPTIONS[3], [remoteType]);
  const protocolEngine: ProtocolEngineType = selectedFixture?.supportedEngines?.[0] || activeRemoteMeta.engine;
  const normalizedDeviceId = normalizeHexDeviceId(deviceId);
  const computedZoneKey = initialZoneKey?.trim() || normalizeZoneKey(normalizedDeviceId, remoteType, Number(groupId) || 0);

  const currentDraft: ZoneBridgeDraft = {
    fixtureId: selectedFixture?.id || '',
    remoteType,
    protocolEngine,
    deviceId: normalizedDeviceId,
    groupId: Math.max(0, Math.min(99, Math.trunc(Number(groupId) || 0))),
    customZoneLabel: customZoneLabel.trim() || selectedFixture?.defaultName || `Zone ${groupId}`,
    roomName: roomName.trim(),
  };

  const filteredFixtures = useMemo(() => {
    const q = fixtureSearch.trim().toLowerCase();
    if (!q) return fixtures;
    return fixtures.filter((f) => f.sku.toLowerCase().includes(q) || f.defaultName.toLowerCase().includes(q));
  }, [fixtures, fixtureSearch]);

  const handleTestAction = async (command: 'ON' | 'OFF' | 'PAIR' | 'UNPAIR') => {
    if (!onSendTestCommand) return;
    setBusyCommand(command);
    setStatusMessage(null);
    try {
      await onSendTestCommand(currentDraft, command);
      setStatusMessage(`Sent ${command} -> ${normalizedDeviceId} (${remoteType} ch ${currentDraft.groupId})`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : `Failed to send ${command}`);
    } finally {
      setBusyCommand(null);
    }
  };

  const handleSaveAssignment = () => {
    const existing = existingAssignments[computedZoneKey] || { zoneKey: computedZoneKey };
    const assignment: ZoneVisualAssignment = {
      ...existing,
      zoneKey: computedZoneKey,
      fixtureId: selectedFixture?.id || existing.fixtureId,
      customZoneLabel: currentDraft.customZoneLabel,
      roomName: currentDraft.roomName || existing.roomName,
    };
    const updatedAssignments = upsertZoneAssignment(assignment);
    onComplete?.({ zoneKey: computedZoneKey, assignment, draft: currentDraft, updatedAssignments });
  };

  return (
    <div style={{ borderRadius: '14px', padding: '16px', backgroundColor: 'rgba(15, 23, 42, 0.92)', border: '1px solid rgba(148, 163, 184, 0.24)', color: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.02rem' }}>Zone Bridge Wizard</h3>
          <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '2px' }}>Step {step} of 3 · Target key: <code>{computedZoneKey}</code></div>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          {[1, 2, 3].map((s) => (
            <button key={s} type="button" onClick={() => setStep(s as 1 | 2 | 3)} style={{ padding: '5px 10px', borderRadius: '8px', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer', border: step === s ? '1px solid rgba(96, 165, 250, 0.85)' : '1px solid rgba(148, 163, 184, 0.2)', backgroundColor: step === s ? 'rgba(37, 99, 235, 0.35)' : 'rgba(30, 41, 59, 0.6)', color: '#f8fafc' }}>
              {s === 1 ? '1. Fixture' : s === 2 ? '2. Protocol & Ch' : '3. Test & Save'}
            </button>
          ))}
        </div>
      </div>

      {step === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <input type="search" value={fixtureSearch} onChange={(e) => setFixtureSearch(e.target.value)} placeholder="Filter fixtures by SKU or name..." style={{ padding: '8px 11px', borderRadius: '8px', border: '1px solid rgba(148, 163, 184, 0.3)', backgroundColor: 'rgba(30, 41, 59, 0.9)', color: '#f8fafc', fontSize: '0.84rem' }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '10px', maxHeight: '280px', overflowY: 'auto' }}>
            {filteredFixtures.map((fixture) => {
              const active = fixture.id === selectedFixture?.id;
              return (
                <button key={fixture.id} type="button" onClick={() => setSelectedFixtureId(fixture.id)} style={{ textAlign: 'left', padding: '9px', borderRadius: '10px', cursor: 'pointer', backgroundColor: active ? 'rgba(37, 99, 235, 0.25)' : 'rgba(30, 41, 59, 0.65)', border: active ? '1px solid rgba(96, 165, 250, 0.9)' : '1px solid rgba(148, 163, 184, 0.18)', color: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <img src={fixture.imagePath} onError={(e) => { const el = e.currentTarget; if (!el.dataset.fb) { el.dataset.fb = '1'; el.src = buildFixtureDataUri('MiBoxer Fixture', '', ''); } }} alt={`${fixture.sku} ${fixture.defaultName}`} style={{ width: '100%', height: '72px', objectFit: 'contain', borderRadius: '6px', backgroundColor: 'rgba(15, 23, 42, 0.6)' }}  />
                  <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{fixture.defaultName}</div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{fixture.sku}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 2 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.8rem' }}>
            <span>Remote Type</span>
            <select value={remoteType} onChange={(e) => setRemoteType(e.target.value as RemoteTypeId)} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148, 163, 184, 0.3)', backgroundColor: 'rgba(30, 41, 59, 0.95)', color: '#f8fafc' }}>
              {REMOTE_OPTIONS.map((opt) => <option key={opt.id} value={opt.id}>{opt.label}</option>)}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.8rem' }}>
            <span>Hub Device ID</span>
            <input type="text" value={deviceId} onChange={(e) => setDeviceId(e.target.value)} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148, 163, 184, 0.3)', backgroundColor: 'rgba(30, 41, 59, 0.95)', color: '#f8fafc' }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.8rem' }}>
            <span>Zone / Channel ID (0..{activeRemoteMeta.maxChannel})</span>
            <input type="number" min={0} max={99} value={groupId} onChange={(e) => setGroupId(Number(e.target.value))} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148, 163, 184, 0.3)', backgroundColor: 'rgba(30, 41, 59, 0.95)', color: '#f8fafc' }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.8rem' }}>
            <span>Zone Label</span>
            <input type="text" value={customZoneLabel} onChange={(e) => setCustomZoneLabel(e.target.value)} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148, 163, 184, 0.3)', backgroundColor: 'rgba(30, 41, 59, 0.95)', color: '#f8fafc' }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.8rem' }}>
            <span>Room / Area</span>
            <input type="text" value={roomName} onChange={(e) => setRoomName(e.target.value)} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(148, 163, 184, 0.3)', backgroundColor: 'rgba(30, 41, 59, 0.95)', color: '#f8fafc' }} />
          </label>
        </div>
      )}

      {step === 3 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '0.82rem' }}>
            <strong>{currentDraft.customZoneLabel}</strong> {'->'} <code>{normalizedDeviceId}</code> (<code>{remoteType}</code> ch <code>{currentDraft.groupId}</code>)
          </div>
          {onSendTestCommand && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              {(['ON', 'OFF', 'PAIR', 'UNPAIR'] as const).map((cmd) => (
                <button key={cmd} type="button" disabled={Boolean(busyCommand)} onClick={() => handleTestAction(cmd)} style={{ padding: '5px 10px', borderRadius: '7px', border: '1px solid rgba(148, 163, 184, 0.3)', backgroundColor: 'rgba(30, 41, 59, 0.9)', color: '#f8fafc', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}>
                  {cmd}
                </button>
              ))}
            </div>
          )}
          {statusMessage && <div style={{ fontSize: '0.78rem', color: '#86efac' }}>{statusMessage}</div>}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', paddingTop: '8px', borderTop: '1px solid rgba(148, 163, 184, 0.16)' }}>
        <div>{onCancel && <button type="button" onClick={onCancel} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid rgba(148, 163, 184, 0.25)', backgroundColor: 'transparent', color: '#cbd5e1', fontSize: '0.8rem', cursor: 'pointer' }}>Cancel</button>}</div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {step > 1 && <button type="button" onClick={() => setStep((prev) => (prev - 1) as 1 | 2 | 3)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid rgba(148, 163, 184, 0.3)', backgroundColor: 'rgba(30, 41, 59, 0.85)', color: '#f8fafc', fontSize: '0.8rem', cursor: 'pointer' }}>Back</button>}
          {step < 3 ? (
            <button type="button" onClick={() => setStep((prev) => (prev + 1) as 1 | 2 | 3)} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid rgba(96, 165, 250, 0.65)', backgroundColor: 'rgba(37, 99, 235, 0.55)', color: '#ffffff', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>Next</button>
          ) : (
            <button type="button" onClick={handleSaveAssignment} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid rgba(74, 222, 128, 0.7)', backgroundColor: 'rgba(22, 163, 74, 0.45)', color: '#ffffff', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>Save Zone Binding</button>
          )}
        </div>
      </div>
    </div>
  );
};
