import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useZoneVisualCards, type IncomingHubPacket, type LiveZoneSnapshot } from '../../hooks/use-zone-visual-cards';
import type { CatalogFixture } from '../../lib/fixture-catalog';
import { MIBOXER_CATALOG_FIXTURES } from '../../lib/miboxer-catalog-adapter';
import { loadZoneAssignments, upsertZoneAssignment, type ZoneAssignmentsMap } from '../../lib/zone-assignment-storage';
import { FixtureCatalogGrid } from './fixture-catalog-grid';
import { ZoneBridgeWizard, type ZoneBridgeDraft } from './zone-bridge-wizard';
import { ZoneVisualCard } from './zone-visual-card';
import { detectStudioLang, saveStudioLang, STUDIO_UI_TEXT, type StudioLang } from './catalog-i18n';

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
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect width="320" height="200" rx="14" fill="#1e293b"/><circle cx="160" cy="76" r="32" fill="#fbbf24" fill-opacity="0.2" stroke="#fbbf24" stroke-width="2"/><text x="160" y="142" text-anchor="middle" fill="#f8fafc" font-family="Arial,sans-serif" font-size="14" font-weight="700">' + safeTitle + '</text><text x="160" y="166" text-anchor="middle" fill="#38bdf8" font-family="Arial,sans-serif" font-size="12">' + safeSub + '</text></svg>';
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

const DEFAULT_ZONES: LiveZoneSnapshot[] = [
  { zoneKey: '0x1234:rgb_cct:1', title: 'Zone 1', deviceId: '0x1234', remoteType: 'fut092', groupId: 1, state: 'ON', brightness: 220, colorTempMireds: 290 },
  { zoneKey: '0x0944:fut090:99', title: '99-Ch LCD Zone 99', deviceId: '0x0944', remoteType: 'fut090', groupId: 99, state: 'ON', brightness: 200, mode: 1 },
];

export const ZoneVisualStudioView: React.FC<ZoneVisualStudioViewProps> = ({
  hubHost = '192.168.7.121',
  wsPort = 81,
  httpPort = 80,
  initialZones = DEFAULT_ZONES,
  fixtures = MIBOXER_CATALOG_FIXTURES,
  onSendZoneCommand,
  onSendBridgeTestCommand,
}) => {

  const [zones, setZones] = useState<LiveZoneSnapshot[]>(initialZones);
  const [assignmentsByZone, setAssignmentsByZone] = useState<ZoneAssignmentsMap>(() => loadZoneAssignments());
  const [incomingPackets, setIncomingPackets] = useState<IncomingHubPacket[]>([]);
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [selectedZoneKey, setSelectedZoneKey] = useState<string>(initialZones[0]?.zoneKey || '');
  const [wizardOpen, setWizardOpen] = useState<boolean>(false);
  const [wizardFixtureId, setWizardFixtureId] = useState<string | undefined>(undefined);
  const [wizardZoneKey, setWizardZoneKey] = useState<string | undefined>(undefined);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  useEffect(() => {
    const url = `ws://${hubHost}:${wsPort}`;
    setWsStatus('connecting');
    let socket: WebSocket | null = null;
    let disposed = false;

    try {
      socket = new WebSocket(url);
      socket.onopen = () => { if (!disposed) setWsStatus('connected'); };
      socket.onclose = () => { if (!disposed) setWsStatus('disconnected'); };
      socket.onerror = () => { if (!disposed) setWsStatus('disconnected'); };
      socket.onmessage = (event) => {
        if (disposed || typeof event.data !== 'string') return;
        const parsedPackets = extractPacketsFromPayload(event.data);
        if (parsedPackets.length > 0) setIncomingPackets((prev) => [...prev.slice(-249), ...parsedPackets]);
      };
    } catch {
      setWsStatus('disconnected');
    }

    return () => {
      disposed = true;
      if (socket) {
        socket.onopen = null; socket.onclose = null; socket.onerror = null; socket.onmessage = null;
        socket.close();
      }
    };
  }, [hubHost, wsPort]);

  const ensureZonePresent = useCallback((zoneKey: string, draft?: ZoneBridgeDraft) => {
    setZones((prev) => {
      if (prev.some((z) => z.zoneKey === zoneKey) || !draft) return prev;
      return [...prev, { zoneKey, title: stripCatalogHtml(draft.customZoneLabel), deviceId: draft.deviceId, remoteType: draft.remoteType, groupId: draft.groupId, state: 'ON', brightness: 200 }];
    });
  }, []);

  const handleToggleState = useCallback(async (zoneKey: string, nextState: 'ON' | 'OFF') => {
    const targetZone = zones.find((z) => z.zoneKey === zoneKey);
    setIncomingPackets((prev) => [...prev.slice(-249), { zoneKey, state: nextState }]);
    if (targetZone && onSendZoneCommand) {
      await onSendZoneCommand({ hubHost, httpPort, deviceId: targetZone.deviceId, remoteType: targetZone.remoteType, groupId: targetZone.groupId, state: nextState });
    }
  }, [zones, onSendZoneCommand, hubHost, httpPort]);

  const handleOpenWizardForZone = useCallback((zoneKey: string) => {
    setSelectedZoneKey(zoneKey);
    setWizardZoneKey(zoneKey);
    setWizardFixtureId(assignmentsByZone[zoneKey]?.fixtureId);
    setWizardOpen(true);
  }, [assignmentsByZone]);

  const handleAssignFixtureFromCatalog = useCallback((fixture: CatalogFixture, zoneKey?: string) => {
    const resolvedKey = zoneKey || selectedZoneKey;
    if (!resolvedKey) {
      setWizardFixtureId(fixture.id);
      setWizardZoneKey(undefined);
      setWizardOpen(true);
      return;
    }
    const updated = upsertZoneAssignment({
      ...(assignmentsByZone[resolvedKey] || { zoneKey: resolvedKey }),
      zoneKey: resolvedKey,
      fixtureId: fixture.id,
      customZoneLabel: assignmentsByZone[resolvedKey]?.customZoneLabel || fixture.defaultName,
    });
    setAssignmentsByZone(updated);
    setSelectedZoneKey(resolvedKey);
    setBannerNotice(`Assigned ${fixture.sku} (${fixture.defaultName}) to ${resolvedKey}`);
  }, [selectedZoneKey, assignmentsByZone]);

  const { cards } = useZoneVisualCards({
    zones,
    assignmentsByZone,
    incomingPackets,
    onToggleState: handleToggleState,
    onAssignFixture: handleOpenWizardForZone,
  });

  const zoneOptions = useMemo(
    () => cards.map((c) => ({ zoneKey: c.zoneKey, label: stripCatalogHtml(`${c.title} (${c.remoteType} · Ch ${c.groupId})`), remoteType: c.remoteType, groupId: c.groupId })),
    [cards]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '16px', color: '#f8fafc' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '12px 16px', borderRadius: '14px', backgroundColor: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(148, 163, 184, 0.22)' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Smart Zone Studio</h2>
          <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '3px' }}>Hub <code>{hubHost}</code> · WebSocket <code>:{wsPort}</code> ({wsStatus}) · {incomingPackets.length} packets buffered</div>
        </div>
        <button type="button" onClick={() => { setWizardZoneKey(undefined); setWizardFixtureId(undefined); setWizardOpen((prev) => !prev); }} style={{ padding: '8px 13px', borderRadius: '9px', border: '1px solid rgba(96, 165, 250, 0.7)', backgroundColor: 'rgba(37, 99, 235, 0.4)', color: '#ffffff', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}>
          {wizardOpen ? 'Close Bridge Wizard' : 'Smart Zone Studio'}
        </button>
      </header>

      {bannerNotice && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 14px', borderRadius: '10px', backgroundColor: 'rgba(20, 83, 45, 0.55)', border: '1px solid rgba(74, 222, 128, 0.45)', fontSize: '0.8rem' }}>
          <span>{bannerNotice}</span>
          <button type="button" onClick={() => setBannerNotice(null)} style={{ background: 'transparent', border: 'none', color: '#dcfce7', cursor: 'pointer', fontSize: '0.8rem' }}>Dismiss</button>
        </div>
      )}

      {wizardOpen && (
        <ZoneBridgeWizard
          fixtures={fixtures}
          initialFixtureId={wizardFixtureId}
          initialZoneKey={wizardZoneKey}
          existingAssignments={assignmentsByZone}
          onSendTestCommand={onSendBridgeTestCommand}
          onCancel={() => setWizardOpen(false)}
          onComplete={({ zoneKey, draft, updatedAssignments }) => {
            setAssignmentsByZone(updatedAssignments);
            ensureZonePresent(zoneKey, draft);
            setSelectedZoneKey(zoneKey);
            setWizardOpen(false);
            setBannerNotice('Saved zone bridge mapping (' + draft.deviceId + ' ch ' + draft.groupId + ')');
          }}
        />
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <h3 style={{ margin: 0, fontSize: '0.98rem' }}>Live Zone Visuals</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' }}>
          {cards.map((card) => (
            <div key={card.zoneKey} onClick={() => setSelectedZoneKey(card.zoneKey)} style={{ borderRadius: '16px', outline: selectedZoneKey === card.zoneKey ? '2px solid rgba(96, 165, 250, 0.85)' : 'none' }}>
              <ZoneVisualCard {...card} />
            </div>
          ))}
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <h3 style={{ margin: 0, fontSize: '0.98rem' }}>MiBoxer Fixture Catalog</h3>
        <FixtureCatalogGrid
          fixtures={fixtures}
          zones={zoneOptions}
          selectedZoneKey={selectedZoneKey}
          activeFixtureId={selectedZoneKey ? assignmentsByZone[selectedZoneKey]?.fixtureId : undefined}
          onSelectZoneKey={setSelectedZoneKey}
          onAssignFixture={handleAssignFixtureFromCatalog}
        />
      </section>
    </div>
  );
};



