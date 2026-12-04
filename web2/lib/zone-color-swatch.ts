export interface ZoneColorInput {
  state?: 'ON' | 'OFF' | string | null;
  brightness?: number | null;
  hue?: number | null;
  saturation?: number | null;
  colorTempMireds?: number | null;
  mode?: number | null;
}

export interface ZoneColorSwatchResult {
  isOn: boolean;
  brightnessRatio: number;
  swatchCss: string;
  glowColorCss: string;
  glowOpacity: number;
  modeBadge: string | null;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function miredsToRgb(mireds: number): { r: number; g: number; b: number } {
  const clampedMireds = clamp(mireds, 153, 370);
  const t = (clampedMireds - 153) / (370 - 153);
  return {
    r: Math.round(215 + t * (255 - 215)),
    g: Math.round(232 + t * (196 - 232)),
    b: Math.round(255 + t * (138 - 255)),
  };
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (hue < 60) { rPrime = c; gPrime = x; }
  else if (hue < 120) { rPrime = x; gPrime = c; }
  else if (hue < 180) { gPrime = c; bPrime = x; }
  else if (hue < 240) { gPrime = x; bPrime = c; }
  else if (hue < 300) { rPrime = x; bPrime = c; }
  else { rPrime = c; bPrime = x; }

  return {
    r: Math.round((rPrime + m) * 255),
    g: Math.round((gPrime + m) * 255),
    b: Math.round((bPrime + m) * 255),
  };
}

export function computeZoneColorSwatch(input: ZoneColorInput): ZoneColorSwatchResult {
  const isOn = String(input.state ?? '').toUpperCase() === 'ON';
  const rawBrightness = input.brightness ?? (isOn ? 200 : 0);
  const brightnessRatio = isOn ? clamp(rawBrightness / 255, 0.08, 1) : 0;

  const hasHue = typeof input.hue === 'number' && Number.isFinite(input.hue);
  const normalizedSat =
    typeof input.saturation === 'number' && Number.isFinite(input.saturation)
      ? input.saturation > 100
        ? clamp((input.saturation / 255) * 100, 0, 100)
        : clamp(input.saturation, 0, 100)
      : hasHue
        ? 100
        : 0;

  const hasColorTemp =
    typeof input.colorTempMireds === 'number' && Number.isFinite(input.colorTempMireds);

  let rgb: { r: number; g: number; b: number };
  if (hasHue && normalizedSat > 4) {
    const hueDeg = input.hue! > 200 ? input.hue! % 360 : (input.hue! / 200) * 360;
    const lightness = 42 + brightnessRatio * 14;
    rgb = hslToRgb(hueDeg, normalizedSat, lightness);
  } else if (hasColorTemp) {
    rgb = miredsToRgb(input.colorTempMireds!);
  } else {
    rgb = miredsToRgb(260);
  }

  const modeNum =
    typeof input.mode === 'number' && Number.isFinite(input.mode) && input.mode > 0
      ? Math.round(input.mode)
      : null;
  const modeBadge = isOn && modeNum !== null ? `Mode ${modeNum}` : null;

  if (!isOn) {
    return {
      isOn: false,
      brightnessRatio: 0,
      swatchCss: 'linear-gradient(135deg, rgba(30, 36, 48, 0.92), rgba(17, 21, 30, 0.96))',
      glowColorCss: 'rgba(148, 163, 184, 0)',
      glowOpacity: 0,
      modeBadge: null,
    };
  }

  const { r, g, b } = rgb;
  const alpha = Number((0.25 + brightnessRatio * 0.65).toFixed(2));
  const secondaryAlpha = Number((alpha * 0.55).toFixed(2));
  const glowOpacity = Number(clamp(0.15 + brightnessRatio * 0.75, 0.15, 0.9).toFixed(2));

  const swatchCss =
    modeNum !== null
      ? `linear-gradient(135deg, rgba(${r}, ${g}, ${b}, ${alpha}), rgba(${Math.min(255, r + 35)}, ${Math.min(255, g + 25)}, ${Math.min(255, b + 35)}, ${secondaryAlpha}))`
      : `linear-gradient(135deg, rgba(${r}, ${g}, ${b}, ${alpha}), rgba(${r}, ${g}, ${b}, ${secondaryAlpha}))`;

  return {
    isOn: true,
    brightnessRatio,
    swatchCss,
    glowColorCss: `rgba(${r}, ${g}, ${b}, ${glowOpacity})`,
    glowOpacity,
    modeBadge,
  };
}
