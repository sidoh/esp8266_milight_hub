import type { ZoneVisualAssignment } from './fixture-catalog';

export const ZONE_VISUAL_ASSIGNMENTS_STORAGE_KEY = 'esp8266_milight_hub.web2.zone_visual_assignments.v1';
export type ZoneAssignmentsMap = Record<string, ZoneVisualAssignment>;

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const probeKey = '__web2_storage_probe__';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    return window.localStorage;
  } catch {
    return null;
  }
}

function sanitizeAssignment(raw: unknown, fallbackKey?: string): ZoneVisualAssignment | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const zoneKey =
    typeof obj.zoneKey === 'string' && obj.zoneKey.trim()
      ? obj.zoneKey.trim()
      : fallbackKey?.trim() || '';
  if (!zoneKey) return null;

  const assignment: ZoneVisualAssignment = { zoneKey };
  if (typeof obj.fixtureId === 'string' && obj.fixtureId.trim()) assignment.fixtureId = obj.fixtureId.trim();
  if (typeof obj.customZoneLabel === 'string' && obj.customZoneLabel.trim()) assignment.customZoneLabel = obj.customZoneLabel.trim();
  if (typeof obj.roomName === 'string' && obj.roomName.trim()) assignment.roomName = obj.roomName.trim();
  if (typeof obj.customImageUrl === 'string' && obj.customImageUrl.trim()) assignment.customImageUrl = obj.customImageUrl.trim();
  if (typeof obj.accentOverride === 'string' && obj.accentOverride.trim()) assignment.accentOverride = obj.accentOverride.trim();
  return assignment;
}

export function loadZoneAssignments(storageKey: string = ZONE_VISUAL_ASSIGNMENTS_STORAGE_KEY): ZoneAssignmentsMap {
  const storage = getSafeLocalStorage();
  if (!storage) return {};
  try {
    const rawText = storage.getItem(storageKey);
    if (!rawText) return {};
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: ZoneAssignmentsMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const clean = sanitizeAssignment(value, key);
      if (clean) result[clean.zoneKey] = clean;
    }
    return result;
  } catch {
    return {};
  }
}

export function saveZoneAssignments(assignments: ZoneAssignmentsMap, storageKey: string = ZONE_VISUAL_ASSIGNMENTS_STORAGE_KEY): boolean {
  const storage = getSafeLocalStorage();
  if (!storage) return false;
  try {
    const cleanMap: ZoneAssignmentsMap = {};
    for (const [key, value] of Object.entries(assignments)) {
      const clean = sanitizeAssignment(value, key);
      if (clean) cleanMap[clean.zoneKey] = clean;
    }
    storage.setItem(storageKey, JSON.stringify(cleanMap));
    return true;
  } catch {
    return false;
  }
}

export function upsertZoneAssignment(assignment: ZoneVisualAssignment, storageKey: string = ZONE_VISUAL_ASSIGNMENTS_STORAGE_KEY): ZoneAssignmentsMap {
  const current = loadZoneAssignments(storageKey);
  const clean = sanitizeAssignment(assignment);
  if (!clean) return current;
  const updated: ZoneAssignmentsMap = { ...current, [clean.zoneKey]: clean };
  saveZoneAssignments(updated, storageKey);
  return updated;
}

export function removeZoneAssignment(zoneKey: string, storageKey: string = ZONE_VISUAL_ASSIGNMENTS_STORAGE_KEY): ZoneAssignmentsMap {
  const trimmedKey = zoneKey.trim();
  const current = loadZoneAssignments(storageKey);
  if (!trimmedKey || !(trimmedKey in current)) return current;
  const updated: ZoneAssignmentsMap = { ...current };
  delete updated[trimmedKey];
  saveZoneAssignments(updated, storageKey);
  return updated;
}
