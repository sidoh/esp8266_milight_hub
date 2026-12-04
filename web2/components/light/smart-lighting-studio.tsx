import React, { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import Wheel from "@uiw/react-color-wheel";
import { hsvaToRgba, rgbaToHsva } from "@uiw/color-convert";
import {
  Sun,
  Sparkles,
  Plus,
  Minus,
  Layers,
  LayoutGrid,
  List,
  Trash2,
  Power,
  CheckCircle2,
  Link2,
  Unlink2,
  LampCeiling,
  Sliders,
  Check,
  X,
} from "lucide-react";
import { schemas } from "@/api/api-zod";
import { api } from "@/lib/api";
import { useLightState } from "@/lib/light-state";
import { useWebSocketContext } from "@/lib/websocket";
import { useToast } from "@/hooks/use-toast";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import ConfirmationDialog from "@/components/confirmation-dialog";
import NewLightForm from "./new-light-form";
import { LightList } from "./light-list";
import { RemoteTypeCapabilities } from "./remote-data";
import { FixtureCatalogGrid } from "./fixture-catalog-grid";
import { ENRICHED_24GHZ_CATALOG, EnrichedCatalogFixture } from "./offline-catalog-thumbs";
import { StudioLang } from "./catalog-i18n";

type GatewayItem = z.infer<typeof schemas.GatewayListItem>;
type GroupStateUpdate = z.infer<typeof schemas.NormalizedGroupState>;
type TrackMode = "bri" | "cct" | "hue" | "sat";

export interface ZoneFixtureEntry {
  sku: string;
  qty: number;
}

export interface CustomZonePreset {
  id: string;
  name: string;
  mode: "cct" | "rgb";
  level: number;
  kelvin?: number;
  h?: number;
  s?: number;
}

const ZONE_STACK_STORAGE_KEY = "miboxer_zone_fixture_stack_v3";
const LEGACY_SKU_MAP_KEY = "miboxer_zone_fixture_sku_v2";
const CUSTOM_PRESETS_KEY = "miboxer_zone_custom_presets_v1";

function loadZoneStacks(): Record<string, ZoneFixtureEntry[]> {
  try {
    const raw = localStorage.getItem(ZONE_STACK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    }
    const legacy = JSON.parse(localStorage.getItem(LEGACY_SKU_MAP_KEY) || "{}");
    const migrated: Record<string, ZoneFixtureEntry[]> = {};
    for (const [k, sku] of Object.entries(legacy)) {
      if (typeof sku === "string" && sku) migrated[k] = [{ sku: sku.toUpperCase(), qty: 1 }];
    }
    return migrated;
  } catch {
    return {};
  }
}

function saveZoneStacks(next: Record<string, ZoneFixtureEntry[]>) {
  try {
    localStorage.setItem(ZONE_STACK_STORAGE_KEY, JSON.stringify(next));
  } catch {}
}

function loadCustomPresets(): Record<string, CustomZonePreset[]> {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_PRESETS_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function saveCustomPresets(next: Record<string, CustomZonePreset[]>) {
  try {
    localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next));
  } catch {}
}

// Instant bilingual hook synced to MainNav's LanguageSwitcher (mlrs_ui_lang_v1 & html[lang])
function useHubLocale(): StudioLang {
  const readLang = (): StudioLang => {
    try {
      const htmlLang = document.documentElement.getAttribute("lang") || "";
      const stored =
        localStorage.getItem("mlrs_ui_lang_v1") ||
        localStorage.getItem("milight_studio_lang") ||
        "";
      if (/^zh/i.test(stored) || /^zh/i.test(htmlLang)) return "zh-CN";
    } catch {}
    return "en";
  };

  const [lang, setLang] = useState<StudioLang>(readLang);

  useEffect(() => {
    const sync = () => setLang((prev) => {
      const next = readLang();
      return prev === next ? prev : next;
    });
    window.addEventListener("storage", sync);
    window.addEventListener("click", () => window.setTimeout(sync, 20));
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "class"] });
    const iv = window.setInterval(sync, 350);
    return () => {
      window.removeEventListener("storage", sync);
      obs.disconnect();
      window.clearInterval(iv);
    };
  }, []);

  return lang;
}

function makeZoneKey(dev: GatewayItem["device"]): string {
  return `${dev.device_type}:${dev.device_id}:${dev.group_id}`;
}

function formatHexId(id: number): string {
  return "0x" + Number(id || 0).toString(16).toUpperCase().padStart(4, "0");
}

function parseNumericSpec(str?: string): number {
  if (!str) return 0;
  const m = str.replace(/\s+/g, "").match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

function kelvinToRgbAndLabel(kelvinPct?: number): {
  k: number;
  r: number;
  g: number;
  b: number;
  shortEn: string;
  shortZh: string;
} {
  const p = typeof kelvinPct === "number" ? Math.max(0, Math.min(100, kelvinPct)) : 50;
  const k = Math.round((6500 - (p / 100) * 3800) / 50) * 50;
  let r: number, g: number, b: number;
  if (p <= 50) {
    const t = p / 50;
    r = Math.round(186 + (255 - 186) * t);
    g = Math.round(230 + (246 - 230) * t);
    b = Math.round(253 + (224 - 253) * t);
  } else {
    const t = (p - 50) / 50;
    r = Math.round(255 + (251 - 255) * t);
    g = Math.round(246 + (169 - 246) * t);
    b = Math.round(224 + (44 - 224) * t);
  }
  const shortEn = k <= 3100 ? "Warm" : k <= 4600 ? "Neutral" : "Day";
  const shortZh = k <= 3100 ? "暖白" : k <= 4600 ? "自然" : "日光";
  return { k, r, g, b, shortEn, shortZh };
}

interface TactilePillTrackProps {
  onCommitFinal?: (finalVal: number) => void;
  value: number;
  max: number;
  fillBackground?: string;
  trackBackground: string;
  thumbMode?: "fill" | "indicator";
  leftLabel: string;
  rightLabel: string;
  compact?: boolean;
  onChange: (nextVal: number) => void;
}

const TactilePillTrack: React.FC<TactilePillTrackProps> = ({
  value,
  max,
  fillBackground,
  trackBackground,
  thumbMode = "fill",
  leftLabel,
  rightLabel,
  compact = false,
  onChange,
  onCommitFinal,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const calcFromClientX = (clientX: number) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    onChange(Math.round(ratio * max));
  };

  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));

  return (
    <div
      ref={ref}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        calcFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) calcFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        if (draggingRef.current) {
          draggingRef.current = false;
          e.currentTarget.releasePointerCapture(e.pointerId);
          const el = ref.current;
          if (el) {
            const rect = el.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            const exact = Math.round(ratio * max);
            if (onCommitFinal) onCommitFinal(exact);
            else onChange(exact);
          }
        }
      }}
      style={{ background: trackBackground, touchAction: "none" }}
      className={`relative ${
        compact ? "h-7" : "h-8"
      } w-full rounded-lg overflow-hidden select-none cursor-ew-resize border border-black/10 dark:border-white/10 shadow-inner`}
    >
      {thumbMode === "fill" ? (
        <div
          style={{
            width: `${pct}%`,
            background: fillBackground || "rgba(251, 191, 36, 0.85)",
          }}
          className="absolute inset-y-0 left-0 transition-[width] duration-75"
        />
      ) : (
        <div
          style={{ left: `calc(${pct}% - 6px)` }}
          className="absolute top-0.5 bottom-0.5 w-3 rounded bg-white shadow-md border-2 border-slate-900/80 pointer-events-none"
        />
      )}
      <div className="relative z-10 h-full px-2.5 flex items-center justify-between text-[10.5px] font-extrabold pointer-events-none">
        <span className="text-slate-900 dark:text-white drop-shadow-[0_1px_1px_rgba(255,255,255,0.7)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
          {leftLabel}
        </span>
        <span className="text-slate-900 dark:text-white drop-shadow-[0_1px_1px_rgba(255,255,255,0.7)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] tabular-nums">
          {rightLabel}
        </span>
      </div>
    </div>
  );
};

interface BuiltInPreset {
  id: string;
  nameEn: string;
  nameZh: string;
  swatch: string;
  needsColor?: boolean;
  needsCct?: boolean;
  patch: Record<string, any>;
  optimistic: Partial<GroupStateUpdate>;
  h?: number;
  s?: number;
}

// Concise, scannable bilingual preset labels so ALL chips fit on the tile with ZERO horizontal scrollbar!
const HUB_BUILT_IN_PRESETS: BuiltInPreset[] = [
  {
    id: "relax",
    nameEn: "2700K",
    nameZh: "暖光",
    swatch: "#f59e0b",
    needsCct: true,
    patch: { state: "ON", level: 65, kelvin: 95 },
    optimistic: { state: "ON", level: 65, kelvin: 95, color_mode: "color_temp" as any },
  },
  {
    id: "read",
    nameEn: "Read",
    nameZh: "阅读",
    swatch: "#fde047",
    needsCct: true,
    patch: { state: "ON", level: 85, kelvin: 55 },
    optimistic: { state: "ON", level: 85, kelvin: 55, color_mode: "color_temp" as any },
  },
  {
    id: "day",
    nameEn: "Day",
    nameZh: "日光",
    swatch: "#7dd3fc",
    needsCct: true,
    patch: { state: "ON", level: 100, kelvin: 5 },
    optimistic: { state: "ON", level: 100, kelvin: 5, color_mode: "color_temp" as any },
  },
  {
    id: "sunset",
    nameEn: "Sunset",
    nameZh: "落日",
    swatch: "#fb7185",
    needsColor: true,
    h: 14,
    s: 88,
    patch: { state: "ON", level: 75, color: { r: 255, g: 82, b: 30 } },
    optimistic: { state: "ON", level: 75, color: { r: 255, g: 82, b: 30 }, color_mode: "rgb" as any },
  },
  {
    id: "ocean",
    nameEn: "Ocean",
    nameZh: "深海",
    swatch: "#38bdf8",
    needsColor: true,
    h: 202,
    s: 88,
    patch: { state: "ON", level: 70, color: { r: 30, g: 175, b: 255 } },
    optimistic: { state: "ON", level: 70, color: { r: 30, g: 175, b: 255 }, color_mode: "rgb" as any },
  },
  {
    id: "night",
    nameEn: "Night",
    nameZh: "夜灯",
    swatch: "#6366f1",
    patch: { command: "night_mode" },
    optimistic: { state: "ON", level: 1 },
  },
];

export function SmartLightingStudio() {
  const { lightStates, dispatch } = useLightState();
  const { lastMessage } = useWebSocketContext();
  const toast = useToast();
  const lang = useHubLocale();
  const isZh = lang === "zh-CN";

  const [viewMode, setViewMode] = useState<"tiles" | "classic">("tiles");
  const [stacksByZone, setStacksByZone] = useState<Record<string, ZoneFixtureEntry[]>>(loadZoneStacks);
  const [customPresetsByZone, setCustomPresetsByZone] = useState<Record<string, CustomZonePreset[]>>(loadCustomPresets);
  const [trackModeByZone, setTrackModeByZone] = useState<Record<string, TrackMode>>({});
  const [hsvByZone, setHsvByZone] = useState<Record<string, { h: number; s: number }>>({});

  const [inspectedZoneKey, setInspectedZoneKey] = useState<string | null>(null);
  const [aliasDraft, setAliasDraft] = useState<string>("");

  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogTargetZoneKey, setCatalogTargetZoneKey] = useState<string>("");
  const [catalogAddMode, setCatalogAddMode] = useState<"replace" | "append">("append");

  const [addZoneOpen, setAddZoneOpen] = useState(false);
  const [lightToDelete, setLightToDelete] = useState<GatewayItem | null>(null);

  // Single-in-flight coalescing + velocity dead-reckoning queues (prevents TCP socket exhaustion & eliminates bulb catch-up lag!)
  const inFlightZoneRef = useRef<Record<string, boolean>>({});
  const pendingPatchRef = useRef<Record<string, { patch: Record<string, any>; useNormalized: boolean; light: GatewayItem } | null>>({});
  const velocityTrackerRef = useRef<Record<string, { val: number; ts: number; vel: number }>>({});

  useEffect(() => {
    if (lastMessage && lastMessage.t === "packet" && lastMessage.d) {
      dispatch({
        type: "UPDATE_STATE",
        device: {
          device_id: lastMessage.d.di,
          group_id: lastMessage.d.gi,
          device_type: lastMessage.d.rt,
        },
        payload: lastMessage.s,
      });
    }
  }, [lastMessage, dispatch]);

  const catalogBySku = useMemo(() => {
    const map = new Map<string, EnrichedCatalogFixture>();
    for (const item of ENRICHED_24GHZ_CATALOG) map.set(item.sku.toUpperCase(), item);
    return map;
  }, []);

  const lights = lightStates.lights || [];
  const activeOnCount = lights.filter((l) => l.state.state === "ON").length;

  const zoneOptions = useMemo(
    () =>
      lights.map((l) => ({
        zoneKey: makeZoneKey(l.device),
        title: l.device.alias,
        label: `${l.device.alias} (${l.device.device_type.toUpperCase()} · ${isZh ? "通道" : "Ch"} ${l.device.group_id})`,
        remoteType: l.device.device_type,
        groupId: l.device.group_id,
      })),
    [lights, isZh]
  );

  const inspectedLight = useMemo(
    () => lights.find((l) => makeZoneKey(l.device) === inspectedZoneKey) || null,
    [lights, inspectedZoneKey]
  );

  useEffect(() => {
    if (inspectedLight) setAliasDraft(inspectedLight.device.alias);
  }, [inspectedLight]);

  const getZoneHsv = (light: GatewayItem): { h: number; s: number } => {
    const zKey = makeZoneKey(light.device);
    if (hsvByZone[zKey]) return hsvByZone[zKey];
    if (light.state.color) {
      const conv = rgbaToHsva({ ...light.state.color, a: 1 });
      return { h: Math.round(conv.h), s: Math.round(conv.s) };
    }
    return { h: 28, s: 85 };
  };

  // Predictive velocity-lead helper: projects +55ms ahead while scrubbing so physical bulbs track finger motion in real time, then snaps to exact final value on release
  const applyVelocityLead = (zKey: string, field: string, rawVal: number, minV: number, maxV: number, isFinalRelease = false): number => {
    const now = performance.now();
    const prev = velocityTrackerRef.current[zKey + ":" + field];
    if (isFinalRelease || !prev || now - prev.ts > 220) {
      velocityTrackerRef.current[zKey + ":" + field] = { val: rawVal, ts: now, vel: 0 };
      return rawVal;
    }
    const dt = Math.max(8, now - prev.ts);
    const instVel = (rawVal - prev.val) / dt; // units per ms
    const smoothVel = prev.vel * 0.45 + instVel * 0.55;
    velocityTrackerRef.current[zKey + ":" + field] = { val: rawVal, ts: now, vel: smoothVel };
    // Project 55ms ahead during active mid-scrubbing (clamped to safe bounds & max 12% lead)
    const maxLead = (maxV - minV) * 0.12;
    const lead = Math.max(-maxLead, Math.min(maxLead, smoothVel * 55));
    return Math.round(Math.max(minV, Math.min(maxV, rawVal + lead)));
  };

  const flushZoneQueue = async (zKey: string) => {
    if (inFlightZoneRef.current[zKey]) return;
    const nextItem = pendingPatchRef.current[zKey];
    if (!nextItem) return;

    pendingPatchRef.current[zKey] = null;
    inFlightZoneRef.current[zKey] = true;

    const { light, patch, useNormalized } = nextItem;
    const url = `/gateways/${light.device.device_id}/${light.device.device_type}/${light.device.group_id}${
      useNormalized ? "?fmt=normalized" : ""
    }`;

    const ctl = new AbortController();
    const tId = window.setTimeout(() => ctl.abort(), 1500);
    try {
      await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
        signal: ctl.signal,
      });
    } catch {
      // Ignore transient network drops; latest state always wins on next frame
    } finally {
      window.clearTimeout(tId);
      inFlightZoneRef.current[zKey] = false;
      // Immediately dispatch the newest coalesced target if user kept scrubbing while previous packet was in flight!
      if (pendingPatchRef.current[zKey]) {
        flushZoneQueue(zKey);
      }
    }
  };

  const sendZoneCommand = (
    light: GatewayItem,
    patch: Record<string, any>,
    optimistic?: Partial<GroupStateUpdate>,
    useNormalized = true
  ) => {
    const zKey = makeZoneKey(light.device);
    if (optimistic) {
      dispatch({
        type: "UPDATE_STATE",
        device: light.device,
        payload: optimistic as GroupStateUpdate,
      });
    }

    const outgoing = { ...patch };
    if (typeof outgoing.level === "number" && outgoing.level > 0 && outgoing.level < 100) {
      outgoing.level = applyVelocityLead(zKey, "level", outgoing.level, 1, 100, Boolean(outgoing.__final));
    }
    if (typeof outgoing.kelvin === "number") {
      outgoing.kelvin = applyVelocityLead(zKey, "kelvin", outgoing.kelvin, 0, 100, Boolean(outgoing.__final));
    }
    delete outgoing.__final;

    // Merge into latest pending slot (overwrites stale intermediate drag steps!)
    const prevPending = pendingPatchRef.current[zKey]?.patch || {};
    pendingPatchRef.current[zKey] = {
      light,
      useNormalized,
      patch: { ...prevPending, ...outgoing },
    };
    flushZoneQueue(zKey);
  };

  const applyMasterScene = (update: Record<string, any>, optimisticPatch: Partial<GroupStateUpdate>) => {
    if (!lights.length) return;
    api.putGateways([{ gateways: lights.map((l) => l.device), update: update as any }]).catch(() => {});
    dispatch({ type: "UPDATE_ALL_STATE", payload: optimisticPatch as GroupStateUpdate });
  };

  const getEffectiveCaps = (light: GatewayItem, resolvedHw: EnrichedCatalogFixture[]) => {
    const base = RemoteTypeCapabilities[light.device.device_type] || {
      brightness: true,
      colorTemp: true,
      color: true,
    };
    if (!resolvedHw.length) return base;
    const allCaps = new Set(resolvedHw.flatMap((h) => h.capabilities));
    const hwSupportsColor = allCaps.has("rgb_cct") || allCaps.has("rgbw") || allCaps.has("rgb") || allCaps.has("spi_ddp");
    const hwSupportsCct = allCaps.has("rgb_cct") || allCaps.has("cct");
    return {
      brightness: base.brightness,
      color: base.color && hwSupportsColor,
      colorTemp: base.colorTemp && (hwSupportsCct || !allCaps.size),
    };
  };

  const updateZoneHueSat = (light: GatewayItem, nextH: number, nextS: number) => {
    const zKey = makeZoneKey(light.device);
    const clampedH = ((Math.round(nextH) % 360) + 360) % 360;
    const clampedS = Math.max(0, Math.min(100, Math.round(nextS)));
    setHsvByZone((prev) => ({ ...prev, [zKey]: { h: clampedH, s: clampedS } }));
    const rgba = hsvaToRgba({ h: clampedH, s: clampedS, v: 100, a: 1 });
    sendZoneCommand(
      light,
      { state: "ON", color: { r: rgba.r, g: rgba.g, b: rgba.b } },
      { state: "ON", color: { r: rgba.r, g: rgba.g, b: rgba.b }, color_mode: "rgb" as any }
    );
  };

  const handleSaveCustomPreset = (light: GatewayItem) => {
    const zKey = makeZoneKey(light.device);
    const defaultLabel =
      light.state.color_mode === "rgb"
        ? `H${getZoneHsv(light).h}°`
        : `${kelvinToRgbAndLabel(light.state.kelvin).k}K`;
    const name = window.prompt(
      isZh ? "输入此预设的简短名称（最多8字）：" : "Short preset name (max 10 chars):",
      defaultLabel
    );
    if (!name || !name.trim()) return;
    const hsv = getZoneHsv(light);
    const entry: CustomZonePreset = {
      id: `${Date.now()}`,
      name: name.trim().slice(0, 10),
      mode: light.state.color_mode === "rgb" ? "rgb" : "cct",
      level: typeof light.state.level === "number" ? Math.round(light.state.level) : 100,
      kelvin: typeof light.state.kelvin === "number" ? light.state.kelvin : 50,
      h: hsv.h,
      s: hsv.s,
    };
    const existing = customPresetsByZone[zKey] || [];
    const nextZone = [...existing.slice(-2), entry];
    const nextAll = { ...customPresetsByZone, [zKey]: nextZone };
    setCustomPresetsByZone(nextAll);
    saveCustomPresets(nextAll);
  };

  const applyCustomPreset = (light: GatewayItem, preset: CustomZonePreset) => {
    const zKey = makeZoneKey(light.device);
    if (preset.mode === "rgb") {
      const h = preset.h ?? 30;
      const s = preset.s ?? 85;
      setHsvByZone((prev) => ({ ...prev, [zKey]: { h, s } }));
      const rgba = hsvaToRgba({ h, s, v: 100, a: 1 });
      sendZoneCommand(
        light,
        { state: "ON", level: preset.level, color: { r: rgba.r, g: rgba.g, b: rgba.b } },
        {
          state: "ON",
          level: preset.level,
          color: { r: rgba.r, g: rgba.g, b: rgba.b },
          color_mode: "rgb" as any,
        }
      );
    } else {
      const kv = preset.kelvin ?? 50;
      sendZoneCommand(
        light,
        { state: "ON", level: preset.level, kelvin: kv },
        { state: "ON", level: preset.level, kelvin: kv, color_mode: "color_temp" as any }
      );
    }
  };

  const removeCustomPreset = (zKey: string, id: string) => {
    const nextZone = (customPresetsByZone[zKey] || []).filter((p) => p.id !== id);
    const nextAll = { ...customPresetsByZone, [zKey]: nextZone };
    setCustomPresetsByZone(nextAll);
    saveCustomPresets(nextAll);
  };

  const openCatalog = (zoneKey: string, mode: "replace" | "append" = "append") => {
    setCatalogTargetZoneKey(zoneKey);
    setCatalogAddMode(mode);
    setCatalogOpen(true);
  };

  const handleAssignFixture = (fixture: any, targetZone?: string) => {
    const zKey = targetZone || catalogTargetZoneKey || zoneOptions[0]?.zoneKey;
    if (!zKey || !fixture?.sku) return;
    const sku = String(fixture.sku).toUpperCase();
    const cur = stacksByZone[zKey] || [];
    let nextStack: ZoneFixtureEntry[];
    if (catalogAddMode === "replace" || cur.length === 0) {
      nextStack = [{ sku, qty: 1 }];
    } else {
      const idx = cur.findIndex((e) => e.sku === sku);
      nextStack = idx >= 0 ? cur.map((e, i) => (i === idx ? { ...e, qty: e.qty + 1 } : e)) : [...cur, { sku, qty: 1 }];
    }
    const nextAll = { ...stacksByZone, [zKey]: nextStack };
    setStacksByZone(nextAll);
    saveZoneStacks(nextAll);
    setCatalogOpen(false);
    toast.toast({
      title: isZh ? `已绑定 ${sku}` : `Assigned ${sku}`,
      description: isZh ? fixture.cleanNameZh || fixture.cleanName || sku : fixture.cleanName || sku,
    });
  };

  const adjustFixtureQty = (zKey: string, sku: string, delta: number) => {
    const nextStack = (stacksByZone[zKey] || [])
      .map((e) => (e.sku === sku ? { ...e, qty: e.qty + delta } : e))
      .filter((e) => e.qty > 0);
    const nextAll = { ...stacksByZone, [zKey]: nextStack };
    setStacksByZone(nextAll);
    saveZoneStacks(nextAll);
  };

  const primarySkuMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const [zk, list] of Object.entries(stacksByZone)) {
      if (list && list[0]) m[zk] = list[0].sku;
    }
    return m;
  }, [stacksByZone]);

  const computeLivingAura = (light: GatewayItem) => {
    const isOn = light.state.state === "ON";
    const level = typeof light.state.level === "number" ? Math.round(light.state.level) : isOn ? 100 : 0;
    const hsv = getZoneHsv(light);
    const isRgb = light.state.color_mode === "rgb";
    const cct = kelvinToRgbAndLabel(light.state.kelvin);

    const rgb = isRgb ? hsvaToRgba({ h: hsv.h, s: hsv.s, v: 100, a: 1 }) : { r: cct.r, g: cct.g, b: cct.b };
    const solidCss = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    const surfaceAlpha = isOn ? (0.09 + (level / 100) * 0.16).toFixed(3) : "0";
    const glowAlpha = isOn ? (0.2 + (level / 100) * 0.28).toFixed(3) : "0";

    // Crisp, abbreviated bilingual status readout
    const statusSummary = !isOn
      ? isZh
        ? "已关"
        : "Off"
      : isRgb
      ? isZh
        ? `${level}% · 色相${hsv.h}° · 饱和${hsv.s}%`
        : `${level}% · H${hsv.h}° · S${hsv.s}%`
      : `${level}% · ${cct.k}K ${isZh ? cct.shortZh : cct.shortEn}`;

    return { isOn, level, hsv, isRgb, cct, rgb, solidCss, surfaceAlpha, glowAlpha, statusSummary };
  };

  // Reusable Inspector Body (renders as a docked right column on lg+ desktops, and as a clean slide-up modal on portrait/mobile!)
  const renderInspectorCard = (targetLight: GatewayItem) => {
    const zKey = makeZoneKey(targetLight.device);
    const aura = computeLivingAura(targetLight);
    const resolvedStack = (stacksByZone[zKey] || [])
      .map((entry) => ({ entry, hw: catalogBySku.get(entry.sku.toUpperCase()) }))
      .filter((x) => Boolean(x.hw)) as Array<{ entry: ZoneFixtureEntry; hw: EnrichedCatalogFixture }>;
    const caps = getEffectiveCaps(targetLight, resolvedStack.map((x) => x.hw));

    return (
      <div className="rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        <div style={{ height: "5px", background: aura.isOn ? aura.solidCss : "#94a3b8" }} />
        <div className="p-4 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-rose-600">
                {isZh ? "分区精调与硬件配置" : "Zone Studio Inspector"}
              </div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                {targetLight.device.alias}
              </h2>
              <div className="text-[11px] font-semibold text-slate-500">
                {aura.statusSummary} · {targetLight.device.device_type.toUpperCase()}{" "}
                {formatHexId(targetLight.device.device_id)} {isZh ? "通道" : "Ch"}
                {targetLight.device.group_id}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInspectedZoneKey(null)}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="space-y-2.5">
            {caps.color && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-3 flex flex-col items-center gap-2.5">
                <div className="w-full flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  <span>{isZh ? "2D 色相与饱和度色盘" : "2D Hue & Saturation"}</span>
                  <span className="font-mono text-[10.5px] text-slate-500">
                    H:{aura.hsv.h}° · S:{aura.hsv.s}%
                  </span>
                </div>
                <Wheel
                  width={156}
                  height={156}
                  color={{ h: aura.hsv.h, s: aura.hsv.s, v: 100, a: 1 }}
                  onChange={(col) => updateZoneHueSat(targetLight, col.hsva.h, col.hsva.s)}
                />
                <TactilePillTrack
                  compact
                  value={aura.hsv.s}
                  max={100}
                  thumbMode="indicator"
                  trackBackground={`linear-gradient(90deg, #ffffff 0%, hsl(${aura.hsv.h}, 100%, 50%) 100%)`}
                  leftLabel={isZh ? "饱和度" : "Saturation"}
                  rightLabel={`${aura.hsv.s}%`}
                  onChange={(nextS) => updateZoneHueSat(targetLight, aura.hsv.h, nextS)}
                />
              </div>
            )}

            {caps.colorTemp && (
              <TactilePillTrack
                compact
                value={targetLight.state.kelvin ?? 50}
                max={100}
                thumbMode="indicator"
                trackBackground="linear-gradient(90deg, #bae6fd 0%, #fff8e7 50%, #f59e0b 100%)"
                leftLabel={isZh ? "白光色温" : "White Kelvin"}
                rightLabel={`${aura.cct.k}K`}
                onChange={(kv) =>
                  sendZoneCommand(
                    targetLight,
                    { state: "ON", kelvin: kv },
                    { state: "ON", kelvin: kv, color_mode: "color_temp" as any }
                  )
                }
              />
            )}
          </div>

          {/* MiBoxer Dynamic Effects M1..M9 */}
          <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                {isZh ? "动态模式 (M1–M9)" : "Hardware Effects (M1–M9)"}
              </span>
              <div className="inline-flex gap-1">
                <button
                  type="button"
                  onClick={() => sendZoneCommand(targetLight, { command: "mode_speed_down" }, undefined, false)}
                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold hover:bg-slate-200 cursor-pointer"
                >
                  {isZh ? "减速 S-" : "S-"}
                </button>
                <button
                  type="button"
                  onClick={() => sendZoneCommand(targetLight, { command: "mode_speed_up" }, undefined, false)}
                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold hover:bg-slate-200 cursor-pointer"
                >
                  {isZh ? "加速 S+" : "S+"}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-9 gap-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((mNum) => (
                <button
                  key={mNum}
                  type="button"
                  onClick={() => sendZoneCommand(targetLight, { state: "ON", mode: mNum }, { state: "ON" }, false)}
                  className="py-1 rounded-md text-[10.5px] font-extrabold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-rose-500 hover:text-rose-600 cursor-pointer"
                >
                  M{mNum}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Light Zone Stack */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                {isZh ? "灯具硬件配置" : "Zone Hardware"}
              </span>
              <button
                type="button"
                onClick={() => openCatalog(zKey, "append")}
                className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
              >
                {isZh ? "+ 添加灯具" : "+ Add Light"}
              </button>
            </div>

            {resolvedStack.length === 0 ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => openCatalog(zKey, "append")}
                className="w-full h-8 text-xs font-bold border-dashed"
              >
                {isZh ? "从 2.4GHz 目录绑定灯具" : "Assign Fixture from Catalog"}
              </Button>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                {resolvedStack.map(({ entry, hw }) => (
                  <div
                    key={entry.sku}
                    className="flex items-center justify-between gap-2 p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={hw.imageUrl || hw.thumb}
                        alt={hw.sku}
                        className="w-8 h-8 rounded bg-white p-0.5 border border-slate-200 object-contain shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold text-slate-900 dark:text-white">
                          {hw.sku} · {hw.keySpecs?.power || "2.4G"}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {isZh ? hw.cleanNameZh || hw.cleanName : hw.cleanName}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => adjustFixtureQty(zKey, entry.sku, -1)}
                        className="w-5 h-5 rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <Minus size={10} />
                      </button>
                      <span className="w-5 text-center text-[11px] font-extrabold">{entry.qty}×</span>
                      <button
                        type="button"
                        onClick={() => adjustFixtureQty(zKey, entry.sku, 1)}
                        className="w-5 h-5 rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <Plus size={10} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Rename + RF Pair / Unpair / Delete */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex gap-1.5">
              <Input
                value={aliasDraft}
                onChange={(e) => setAliasDraft(e.target.value)}
                className="h-7 text-xs"
                placeholder={isZh ? "分区名称" : "Zone name"}
              />
              <Button
                size="sm"
                onClick={() => {
                  const trimmed = aliasDraft.trim();
                  if (!trimmed) return;
                  api.putAliasesId({ alias: trimmed }, { params: { id: targetLight.device.id } });
                  dispatch({ type: "UPDATE_LIGHT_NAME", device: targetLight.device, name: trimmed });
                  toast.toast({ title: isZh ? "名称已保存" : "Zone renamed", description: trimmed });
                }}
                className="h-7 px-2"
              >
                <Check size={13} />
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  onClick={() => {
                    sendZoneCommand(targetLight, { command: "pair" });
                    toast.toast({ title: isZh ? "已发送对码信号 (Pair)" : "Sent RF Pair Signal" });
                  }}
                  className="h-7 px-2.5 text-[11px] font-bold gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Link2 size={12} />
                  {isZh ? "对码 Pair" : "Pair"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    sendZoneCommand(targetLight, { command: "unpair" });
                    toast.toast({ title: isZh ? "已发送清码信号 (Unpair)" : "Sent RF Unpair Signal" });
                  }}
                  className="h-7 px-2.5 text-[11px] font-bold gap-1 text-amber-700 border-amber-300"
                >
                  <Unlink2 size={12} />
                  {isZh ? "清码 Unpair" : "Unpair"}
                </Button>
              </div>

              <button
                type="button"
                onClick={() => setLightToDelete(targetLight)}
                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                title={isZh ? "删除分区" : "Delete zone"}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full px-2.5 sm:px-4 lg:px-6 2xl:px-8 py-3 space-y-3.5">
      {/* 1. Full-Bleed Responsive Command Header */}
      <header className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded text-[10px] font-extrabold tracking-wider bg-rose-600 text-white">
              MIBOXER
            </span>
            <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
              {isZh ? "智能灯光控制台" : "Lighting Studio"}
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              <span className={`w-1.5 h-1.5 rounded-full ${activeOnCount > 0 ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
              {isZh ? `${activeOnCount}/${lights.length} 开启` : `${activeOnCount}/${lights.length} On`}
            </span>

            {lights.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap sm:ml-2 sm:pl-2.5 sm:border-l border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => applyMasterScene({ state: "ON" }, { state: "ON" })}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-pointer hover:opacity-90"
                >
                  <Power size={10} />
                  {isZh ? "全开" : "All On"}
                </button>
                <button
                  type="button"
                  onClick={() => applyMasterScene({ state: "OFF" }, { state: "OFF" })}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 cursor-pointer hover:opacity-90"
                >
                  <Power size={10} />
                  {isZh ? "全关" : "All Off"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyMasterScene(
                      { state: "ON", level: 70, kelvin: 95 },
                      { state: "ON", level: 70, kelvin: 95, color_mode: "color_temp" as any }
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70 cursor-pointer hover:opacity-90"
                >
                  <Sun size={10} />
                  {isZh ? "全屋暖光" : "2700K"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyMasterScene(
                      { state: "ON", level: 100, kelvin: 5 },
                      { state: "ON", level: 100, kelvin: 5, color_mode: "color_temp" as any }
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800/70 cursor-pointer hover:opacity-90"
                >
                  <Sparkles size={10} />
                  {isZh ? "全屋日光" : "Daylight"}
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openCatalog(inspectedZoneKey || zoneOptions[0]?.zoneKey || "", "append")}
              className="h-7 px-2.5 text-xs gap-1 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 font-bold"
            >
              <Layers size={13} />
              {isZh ? `灯具库 (${ENRICHED_24GHZ_CATALOG.length})` : `Catalog (${ENRICHED_24GHZ_CATALOG.length})`}
            </Button>

            <Button
              size="sm"
              onClick={() => setAddZoneOpen(true)}
              className="h-7 px-2.5 text-xs gap-1 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 text-white font-bold"
            >
              <Plus size={13} />
              {isZh ? "新建分区" : "Add Zone"}
            </Button>

            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 bg-slate-100/80 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setViewMode("tiles")}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                  viewMode === "tiles" ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs" : "text-slate-500"
                }`}
              >
                <LayoutGrid size={12} />
                {isZh ? "磁贴" : "Tiles"}
              </button>
              <button
                type="button"
                onClick={() => setViewMode("classic")}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                  viewMode === "classic" ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs" : "text-slate-500"
                }`}
              >
                <List size={12} />
                {isZh ? "列表" : "List"}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* 2. Adaptive Full-Screen Grid (Scales from 1-col Mobile Portrait -> 2/3-col Landscape/Tablet -> 4-col HD -> 5/6-col 4K!) */}
      {viewMode === "classic" ? (
        <LightList />
      ) : lightStates.isLoading ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 265px), 1fr))",
            gap: "12px",
          }}
        >
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <Skeleton key={n} className="h-[168px] w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className={`grid gap-3.5 items-start ${inspectedLight ? "grid-cols-1 lg:grid-cols-[1fr_330px]" : "grid-cols-1"}`}>
          <section
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 262px), 1fr))",
              gap: "12px",
            }}
          >
            {lights.map((light) => {
              const zKey = makeZoneKey(light.device);
              const isInspected = inspectedZoneKey === zKey;
              const aura = computeLivingAura(light);

              const resolvedStack = (stacksByZone[zKey] || [])
                .map((entry) => ({ entry, hw: catalogBySku.get(entry.sku.toUpperCase()) }))
                .filter((x) => Boolean(x.hw)) as Array<{ entry: ZoneFixtureEntry; hw: EnrichedCatalogFixture }>;

              const primaryHw = resolvedStack[0]?.hw;
              const totalQty = resolvedStack.reduce((s, x) => s + x.entry.qty, 0);
              const totalWatts = resolvedStack.reduce(
                (s, x) => s + parseNumericSpec(x.hw.keySpecs?.power) * x.entry.qty,
                0
              );

              const caps = getEffectiveCaps(light, resolvedStack.map((x) => x.hw));
              const rawTrackMode = trackModeByZone[zKey] || "bri";
              const trackMode: TrackMode =
                rawTrackMode === "cct" && !caps.colorTemp
                  ? "bri"
                  : (rawTrackMode === "hue" || rawTrackMode === "sat") && !caps.color
                  ? "bri"
                  : rawTrackMode;

              const availableBuiltIns = HUB_BUILT_IN_PRESETS.filter((p) => {
                if (p.needsColor && !caps.color) return false;
                if (p.needsCct && !caps.colorTemp) return false;
                return true;
              });
              const userPresets = customPresetsByZone[zKey] || [];

              const cardStyle: React.CSSProperties = aura.isOn
                ? {
                    backgroundImage: `radial-gradient(130% 115% at 0% 0%, rgba(${aura.rgb.r}, ${aura.rgb.g}, ${aura.rgb.b}, ${aura.surfaceAlpha}) 0%, rgba(${aura.rgb.r}, ${aura.rgb.g}, ${aura.rgb.b}, 0.03) 68%, transparent 100%)`,
                    borderColor: isInspected
                      ? "#e11d48"
                      : `rgba(${aura.rgb.r}, ${aura.rgb.g}, ${aura.rgb.b}, 0.55)`,
                    boxShadow: `0 4px 16px -5px rgba(${aura.rgb.r}, ${aura.rgb.g}, ${aura.rgb.b}, ${aura.glowAlpha})`,
                  }
                : {
                    borderColor: isInspected ? "#e11d48" : undefined,
                  };

              const chText = isZh ? `通道${light.device.group_id}` : `Ch${light.device.group_id}`;
              const hwSummaryLine =
                resolvedStack.length > 0
                  ? resolvedStack
                      .map((x) => `${x.entry.qty > 1 ? `${x.entry.qty}×` : ""}${x.hw.sku}`)
                      .join("+") + (totalWatts > 0 ? ` · ${Math.round(totalWatts * 10) / 10}W` : "")
                  : isZh
                  ? "+ 绑定灯具"
                  : "+ Assign Light";

              return (
                <article
                  key={light.device.id ?? zKey}
                  style={cardStyle}
                  className={`rounded-xl border-2 p-3 flex flex-col justify-between gap-2 transition-all duration-150 ${
                    aura.isOn
                      ? "bg-white dark:bg-slate-900"
                      : "bg-slate-50/90 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800/90"
                  }`}
                >
                  {/* Row 1: Compact Halo Thumbnail + Title/Status/Hardware + Tune & Switch */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setInspectedZoneKey(isInspected ? null : zKey)}
                        title={isZh ? "精细调光与硬件配置" : "Open Zone Inspector"}
                        style={
                          aura.isOn
                            ? {
                                backgroundColor: `rgba(${aura.rgb.r}, ${aura.rgb.g}, ${aura.rgb.b}, 0.22)`,
                                borderColor: `rgba(${aura.rgb.r}, ${aura.rgb.g}, ${aura.rgb.b}, 0.6)`,
                                boxShadow: `0 0 10px rgba(${aura.rgb.r}, ${aura.rgb.g}, ${aura.rgb.b}, 0.3)`,
                              }
                            : undefined
                        }
                        className="relative w-10 h-10 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center p-1 shrink-0 cursor-pointer transition"
                      >
                        {primaryHw ? (
                          <img
                            src={primaryHw.imageUrl || primaryHw.thumb}
                            alt={primaryHw.sku}
                            onError={(e) => {
                              if (primaryHw.thumb && e.currentTarget.src !== primaryHw.thumb) {
                                e.currentTarget.src = primaryHw.thumb;
                              }
                            }}
                            className="w-full h-full object-contain rounded bg-white/90"
                          />
                        ) : (
                          <LampCeiling size={18} style={{ color: aura.isOn ? aura.solidCss : "#94a3b8" }} />
                        )}
                        {totalQty > 1 && (
                          <span className="absolute -bottom-1 -right-1 px-1 rounded-full bg-slate-900 text-white text-[9px] font-extrabold leading-tight">
                            {totalQty}×
                          </span>
                        )}
                      </button>

                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setInspectedZoneKey(isInspected ? null : zKey)}
                          className="text-left font-extrabold text-[13.5px] leading-tight text-slate-900 dark:text-slate-50 hover:text-rose-600 transition truncate block max-w-full cursor-pointer"
                        >
                          {light.device.alias}
                        </button>
                        <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 mt-0.5 flex items-center gap-1">
                          <span
                            className="w-2 h-2 rounded-full shrink-0 border border-black/15"
                            style={{ backgroundColor: aura.isOn ? aura.solidCss : "#94a3b8" }}
                          />
                          <span className="truncate">{aura.statusSummary}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            resolvedStack.length > 0 ? setInspectedZoneKey(zKey) : openCatalog(zKey, "append")
                          }
                          className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 truncate block max-w-full cursor-pointer"
                        >
                          {hwSummaryLine} · {chText}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectedZoneKey(isInspected ? null : zKey)}
                        title={isZh ? "打开色盘、动态模式与对码" : "Wheel, Modes & RF Pair"}
                        className={`p-1 rounded-md border cursor-pointer transition ${
                          isInspected
                            ? "bg-rose-600 border-rose-600 text-white"
                            : "bg-white/80 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-400"
                        }`}
                      >
                        <Sliders size={13} />
                      </button>
                      <Switch
                        checked={aura.isOn}
                        onCheckedChange={(checked) =>
                          sendZoneCommand(
                            light,
                            { state: checked ? "ON" : "OFF" },
                            { state: checked ? "ON" : "OFF" }
                          )
                        }
                      />
                    </div>
                  </div>

                  {/* Row 2: Compact 4-Dimension Selector + Tactile Pill Bar */}
                  <div className="space-y-1">
                    <div className="inline-flex rounded-md bg-slate-200/75 dark:bg-slate-800 p-0.5 gap-0.5">
                      <button
                        type="button"
                        onClick={() => setTrackModeByZone((p) => ({ ...p, [zKey]: "bri" }))}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold cursor-pointer transition ${
                          trackMode === "bri"
                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                            : "text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {isZh ? "亮度" : "Bri"}
                      </button>
                      {caps.colorTemp && (
                        <button
                          type="button"
                          onClick={() => setTrackModeByZone((p) => ({ ...p, [zKey]: "cct" }))}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold cursor-pointer transition ${
                            trackMode === "cct"
                              ? "bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-2xs"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {isZh ? "色温" : "CCT"}
                        </button>
                      )}
                      {caps.color && (
                        <>
                          <button
                            type="button"
                            onClick={() => setTrackModeByZone((p) => ({ ...p, [zKey]: "hue" }))}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold cursor-pointer transition ${
                              trackMode === "hue"
                                ? "bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-2xs"
                                : "text-slate-600 dark:text-slate-400"
                            }`}
                          >
                            {isZh ? "色相" : "Hue"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setTrackModeByZone((p) => ({ ...p, [zKey]: "sat" }))}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold cursor-pointer transition ${
                              trackMode === "sat"
                                ? "bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-2xs"
                                : "text-slate-600 dark:text-slate-400"
                            }`}
                          >
                            {isZh ? "饱和" : "Sat"}
                          </button>
                        </>
                      )}
                    </div>

                    {trackMode === "bri" && (
                      <TactilePillTrack
                        compact
                        value={aura.isOn ? aura.level : 0}
                        max={100}
                        trackBackground="rgba(148, 163, 184, 0.22)"
                        fillBackground={
                          aura.isOn
                            ? `linear-gradient(90deg, rgba(${aura.rgb.r},${aura.rgb.g},${aura.rgb.b},0.45), rgba(${aura.rgb.r},${aura.rgb.g},${aura.rgb.b},0.95))`
                            : "rgba(148, 163, 184, 0.4)"
                        }
                        leftLabel={isZh ? "亮度" : "Bri"}
                        rightLabel={`${aura.isOn ? aura.level : 0}%`}
                        onChange={(v) =>
                          sendZoneCommand(
                            light,
                            { state: v > 0 ? "ON" : "OFF", level: v },
                            { state: v > 0 ? "ON" : "OFF", level: v }
                          )
                        }
                      />
                    )}

                    {trackMode === "cct" && (
                      <TactilePillTrack
                        compact
                        value={light.state.kelvin ?? 50}
                        max={100}
                        thumbMode="indicator"
                        trackBackground="linear-gradient(90deg, #bae6fd 0%, #fff8e7 50%, #f59e0b 100%)"
                        leftLabel="6500K"
                        rightLabel={`${aura.cct.k}K`}
                        onChange={(kv) =>
                          sendZoneCommand(
                            light,
                            { state: "ON", kelvin: kv },
                            { state: "ON", kelvin: kv, color_mode: "color_temp" as any }
                          )
                        }
                      />
                    )}

                    {trackMode === "hue" && (
                      <TactilePillTrack
                        compact
                        value={aura.hsv.h}
                        max={360}
                        thumbMode="indicator"
                        trackBackground="linear-gradient(90deg, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)"
                        leftLabel={isZh ? "光谱色相" : "Hue"}
                        rightLabel={`${aura.hsv.h}°`}
                        onChange={(nextH) => updateZoneHueSat(light, nextH, aura.hsv.s)}
                      />
                    )}

                    {trackMode === "sat" && (
                      <TactilePillTrack
                        compact
                        value={aura.hsv.s}
                        max={100}
                        thumbMode="indicator"
                        trackBackground={`linear-gradient(90deg, #ffffff 0%, hsl(${aura.hsv.h}, 100%, 50%) 100%)`}
                        leftLabel={isZh ? "色彩饱和" : "Sat"}
                        rightLabel={`${aura.hsv.s}%`}
                        onChange={(nextS) => updateZoneHueSat(light, aura.hsv.h, nextS)}
                      />
                    )}
                  </div>

                  {/* Row 3: All Scene Pills Shown Directly on Tile (flex-wrap, ZERO horizontal scrollbar!) */}
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    {availableBuiltIns.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          if (preset.h !== undefined && preset.s !== undefined) {
                            setHsvByZone((prev) => ({ ...prev, [zKey]: { h: preset.h!, s: preset.s! } }));
                          }
                          sendZoneCommand(light, preset.patch, preset.optimistic);
                        }}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-white/90 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-400 cursor-pointer transition leading-tight"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: preset.swatch }}
                        />
                        {isZh ? preset.nameZh : preset.nameEn}
                      </button>
                    ))}

                    {userPresets.map((up) => {
                      const upRgb =
                        up.mode === "rgb"
                          ? hsvaToRgba({ h: up.h ?? 30, s: up.s ?? 85, v: 100, a: 1 })
                          : kelvinToRgbAndLabel(up.kelvin);
                      return (
                        <button
                          key={up.id}
                          type="button"
                          onClick={() => applyCustomPreset(light, up)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            removeCustomPreset(zKey, up.id);
                          }}
                          title={isZh ? "右键删除此预设" : "Right-click to remove preset"}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 cursor-pointer leading-tight"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: `rgb(${upRgb.r},${upRgb.g},${upRgb.b})` }}
                          />
                          {up.name}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => handleSaveCustomPreset(light)}
                      title={isZh ? "保存当前灯光状态为快捷预设" : "Save current state as preset"}
                      className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md text-[10px] font-extrabold border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-400 cursor-pointer leading-tight"
                    >
                      +{isZh ? "预设" : ""}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>

          {/* Desktop Docked Inspector (lg and up) */}
          {inspectedLight && (
            <aside className="hidden lg:block lg:sticky lg:top-3">
              {renderInspectorCard(inspectedLight)}
            </aside>
          )}
        </div>
      )}

      {/* Mobile / Portrait Tablet Slide-Up Inspector Sheet (< lg) */}
      {inspectedLight && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto">
            {renderInspectorCard(inspectedLight)}
          </div>
        </div>
      )}

      {/* MiBoxer 2.4GHz Catalog Modal */}
      <Dialog open={catalogOpen} onOpenChange={setCatalogOpen}>
        <DialogContent
          aria-describedby={undefined}
          onPointerDownOutside={(e) => { if ((e.target as HTMLElement)?.closest?.('[data-specs-portal="1"]')) e.preventDefault(); }}
          onInteractOutside={(e) => { if ((e.target as HTMLElement)?.closest?.('[data-specs-portal="1"]')) e.preventDefault(); }}
          onFocusOutside={(e) => { if ((e.target as HTMLElement)?.closest?.('[data-specs-portal="1"]')) e.preventDefault(); }} className="max-w-6xl w-[96vw] max-h-[90vh] overflow-y-auto p-4 sm:p-6 bg-slate-50 dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-extrabold">
              <CheckCircle2 size={18} className="text-rose-600 shrink-0" />
              {isZh
                ? "MiBoxer 2.4GHz 认证灯具、灯带控制器与传感器目录"
                : "MiBoxer 2.4GHz Luminaires, Strip Controllers & Sensors"}
            </DialogTitle>
          </DialogHeader>
          <FixtureCatalogGrid
            lang={lang}
            zones={zoneOptions}
            targetZoneKey={catalogTargetZoneKey}
            onTargetZoneChange={setCatalogTargetZoneKey}
            assignedFixtureByZone={primarySkuMap}
            onAssignFixture={handleAssignFixture}
          />
        </DialogContent>
      </Dialog>

      {/* Add Zone Modal */}
      <Dialog open={addZoneOpen} onOpenChange={setAddZoneOpen}>
        <DialogContent className="w-[94vw] max-w-xl">
          <DialogHeader>
            <DialogTitle className="mb-3">
              {isZh ? "新建 2.4GHz 灯光分区" : "Add New Lighting Zone"}
            </DialogTitle>
          </DialogHeader>
          <NewLightForm
            onSubmit={async (data) => {
              const res = await api.postAliases(data);
              dispatch({ type: "ADD_LIGHT", device: { ...data, id: res.id! } });
              setAddZoneOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      {lightToDelete && (
        <ConfirmationDialog
          open={Boolean(lightToDelete)}
          setOpen={(o) => !o && setLightToDelete(null)}
          onConfirm={async () => {
            await api.deleteAliasesId(undefined, { params: { id: lightToDelete.device.id } });
            dispatch({ type: "DELETE_LIGHT", device: lightToDelete.device });
            if (inspectedZoneKey === makeZoneKey(lightToDelete.device)) setInspectedZoneKey(null);
            setLightToDelete(null);
          }}
          onCancel={() => setLightToDelete(null)}
          title={isZh ? "确认删除分区" : "Confirm Zone Deletion"}
          description={
            isZh
              ? `确定要删除分区「${lightToDelete.device.alias}」吗？`
              : `Are you sure you want to delete "${lightToDelete.device.alias}"?`
          }
        />
      )}
    </div>
  );
}

export default SmartLightingStudio;