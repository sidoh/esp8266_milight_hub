import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ZoneVisualCardProps } from '../components/light/zone-visual-card';
import type { ZoneVisualAssignment } from '../lib/fixture-catalog';
import { findCatalogFixtureById, MIBOXER_CATALOG_FIXTURES } from '../lib/miboxer-catalog-adapter';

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

export interface IncomingHubPacket {
  zoneKey?: string;
  deviceId?: string | number;
  device_id?: string | number;
  remoteType?: string;
  remote_type?: string;
  type?: string;
  groupId?: number;
  group_id?: number;
  group?: number;
  state?: 'ON' | 'OFF' | string;
  status?: 'ON' | 'OFF' | string;
  brightness?: number;
  level?: number;
  hue?: number;
  saturation?: number;
  sat?: number;
  colorTempMireds?: number;
  color_temp?: number;
  kelvin?: number;
  mode?: number;
}

export interface LiveZoneSnapshot {
  zoneKey: string;
  title?: string;
  deviceId: string;
  remoteType: string;
  groupId: number;
  state: 'ON' | 'OFF' | string;
  brightness?: number;
  hue?: number;
  saturation?: number;
  colorTempMireds?: number;
  mode?: number;
}

export interface UseZoneVisualCardsOptions {
  zones: LiveZoneSnapshot[];
  assignmentsByZone?: Record<string, ZoneVisualAssignment>;
  incomingPackets?: IncomingHubPacket[];
  pulseDurationMs?: number;
  onToggleState?: (zoneKey: string, nextState: 'ON' | 'OFF') => void;
  onAssignFixture?: (zoneKey: string) => void;
}

export function normalizeZoneKey(deviceId: string | number, remoteType: string, groupId: number): string {
  const dev = String(deviceId).trim();
  const hexDev = /^0x/i.test(dev)
    ? `0x${dev.slice(2).toLowerCase()}`
    : /^\d+$/.test(dev)
      ? `0x${Number(dev).toString(16)}`
      : dev.toLowerCase();
  return `${hexDev}:${String(remoteType).trim().toLowerCase()}:${Number(groupId)}`;
}

function parsePacketIntoPatch(packet: IncomingHubPacket): { zoneKey?: string; patch: Partial<LiveZoneSnapshot> } {
  const rawDev = packet.deviceId ?? packet.device_id;
  const rawType = packet.remoteType ?? packet.remote_type ?? packet.type;
  const rawGroup = packet.groupId ?? packet.group_id ?? packet.group;

  const zoneKey =
    packet.zoneKey ||
    (rawDev !== undefined && rawType && rawGroup !== undefined
      ? normalizeZoneKey(rawDev, String(rawType), Number(rawGroup))
      : undefined);

  const patch: Partial<LiveZoneSnapshot> = {};
  const nextState = packet.state ?? packet.status;
  if (typeof nextState === 'string' && nextState.trim()) patch.state = nextState.trim().toUpperCase();

  const nextBrightness = packet.brightness ?? packet.level;
  if (typeof nextBrightness === 'number' && Number.isFinite(nextBrightness)) patch.brightness = nextBrightness;

  if (typeof packet.hue === 'number' && Number.isFinite(packet.hue)) patch.hue = packet.hue;

  const nextSat = packet.saturation ?? packet.sat;
  if (typeof nextSat === 'number' && Number.isFinite(nextSat)) patch.saturation = nextSat;

  if (typeof packet.colorTempMireds === 'number' && Number.isFinite(packet.colorTempMireds)) {
    patch.colorTempMireds = packet.colorTempMireds;
  } else if (typeof packet.color_temp === 'number' && Number.isFinite(packet.color_temp)) {
    patch.colorTempMireds = packet.color_temp;
  } else if (typeof packet.kelvin === 'number' && Number.isFinite(packet.kelvin) && packet.kelvin > 0) {
    patch.colorTempMireds = Math.round(1_000_000 / packet.kelvin);
  }

  if (typeof packet.mode === 'number' && Number.isFinite(packet.mode)) patch.mode = packet.mode;
  return { zoneKey, patch };
}

export function useZoneVisualCards({
  zones,
  assignmentsByZone = {},
  incomingPackets = [],
  pulseDurationMs = 900,
  onToggleState,
  onAssignFixture,
}: UseZoneVisualCardsOptions): {
  cards: ZoneVisualCardProps[];
  pulsingZoneKeys: Record<string, boolean>;
  clearPulse: (zoneKey: string) => void;
} {
  const [livePatches, setLivePatches] = useState<Record<string, Partial<LiveZoneSnapshot>>>({});
  const [pulsingZoneKeys, setPulsingZoneKeys] = useState<Record<string, boolean>>({});
  const processedCountRef = useRef<number>(0);
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const triggerPulse = useCallback((zoneKey: string) => {
    if (timersRef.current[zoneKey]) clearTimeout(timersRef.current[zoneKey]);
    setPulsingZoneKeys((prev) => ({ ...prev, [zoneKey]: true }));
    timersRef.current[zoneKey] = setTimeout(() => {
      setPulsingZoneKeys((prev) => {
        const next = { ...prev };
        delete next[zoneKey];
        return next;
      });
      delete timersRef.current[zoneKey];
    }, pulseDurationMs);
  }, [pulseDurationMs]);

  const clearPulse = useCallback((zoneKey: string) => {
    if (timersRef.current[zoneKey]) {
      clearTimeout(timersRef.current[zoneKey]);
      delete timersRef.current[zoneKey];
    }
    setPulsingZoneKeys((prev) => {
      if (!prev[zoneKey]) return prev;
      const next = { ...prev };
      delete next[zoneKey];
      return next;
    });
  }, []);

  useEffect(() => {
    if (incomingPackets.length < processedCountRef.current) processedCountRef.current = 0;
    const newPackets = incomingPackets.slice(processedCountRef.current);
    if (newPackets.length === 0) return;
    processedCountRef.current = incomingPackets.length;

    const batchedPatches: Record<string, Partial<LiveZoneSnapshot>> = {};
    const touchedKeys: string[] = [];

    for (const pkt of newPackets) {
      const { zoneKey, patch } = parsePacketIntoPatch(pkt);
      if (!zoneKey) continue;
      batchedPatches[zoneKey] = { ...(batchedPatches[zoneKey] || {}), ...patch };
      touchedKeys.push(zoneKey);
    }

    if (touchedKeys.length > 0) {
      setLivePatches((prev) => {
        const next = { ...prev };
        for (const key of touchedKeys) next[key] = { ...(next[key] || {}), ...batchedPatches[key] };
        return next;
      });
      for (const key of new Set(touchedKeys)) triggerPulse(key);
    }
  }, [incomingPackets, triggerPulse]);

  useEffect(() => {
    return () => {
      for (const timer of Object.values(timersRef.current)) clearTimeout(timer);
    };
  }, []);

  const cards = useMemo<ZoneVisualCardProps[]>(() => {
    return zones.map((zone) => {
      const patch = livePatches[zone.zoneKey] || {};
      const merged: LiveZoneSnapshot = { ...zone, ...patch };
      const assignment = assignmentsByZone[zone.zoneKey];
      const fixture = findCatalogFixtureById(assignment?.fixtureId, MIBOXER_CATALOG_FIXTURES);

      const title =
        assignment?.customZoneLabel?.trim() ||
        merged.title?.trim() ||
        fixture?.defaultName ||
        `Zone ${merged.groupId}`;

      const subtitleParts = [
        assignment?.roomName?.trim(),
        merged.remoteType,
        merged.deviceId,
        `Ch ${merged.groupId}`,
      ].filter(Boolean);

      return {
        zoneKey: zone.zoneKey,
        title,
        subtitle: stripCatalogHtml(subtitleParts.join(' · ')),
        deviceId: merged.deviceId,
        remoteType: merged.remoteType,
        groupId: merged.groupId,
        state: merged.state,
        brightness: merged.brightness,
        hue: merged.hue,
        saturation: merged.saturation,
        colorTempMireds: merged.colorTempMireds,
        mode: merged.mode,
        fixtureSku: fixture?.sku,
        fixtureImageSrc: assignment?.customImageUrl || fixture?.imagePath,
        recentPacketPulse: Boolean(pulsingZoneKeys[zone.zoneKey]),
        onToggleState,
        onAssignFixture,
      };
    });
  }, [zones, livePatches, assignmentsByZone, pulsingZoneKeys, onToggleState, onAssignFixture]);

  return { cards, pulsingZoneKeys, clearPulse };
}
