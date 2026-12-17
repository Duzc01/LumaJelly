export type HomeAmbientPalette = {
  /** Deep tinted page background color. */
  base: string;
  /** Intermediate tonal wash between the hero bottom and lower library rows. */
  mid: string;
  /** Richer upper ambient wash immediately below the Hero poster. */
  topGlow: string;
  /** Subtle elevated surface tint for cards or section containers. */
  surface: string;
  /** Whether the palette was derived from a poster seed color. */
  isDynamic: boolean;
};

export const DEFAULT_HOME_AMBIENT_PALETTE: HomeAmbientPalette = {
  base: "#101114",
  mid: "#121418",
  topGlow: "#14161B",
  surface: "#181A20",
  isDynamic: false,
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const parseHexColor = (
  input: string | null | undefined,
): { r: number; g: number; b: number } | null => {
  if (!input) return null;
  const normalized = input.trim().replace(/^#/, "");
  if (normalized.length === 3) {
    const r = Number.parseInt(normalized[0] + normalized[0], 16);
    const g = Number.parseInt(normalized[1] + normalized[1], 16);
    const b = Number.parseInt(normalized[2] + normalized[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b };
  }
  if (normalized.length === 6) {
    const r = Number.parseInt(normalized.slice(0, 2), 16);
    const g = Number.parseInt(normalized.slice(2, 4), 16);
    const b = Number.parseInt(normalized.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b };
  }
  if (normalized.length === 8) {
    const r = Number.parseInt(normalized.slice(2, 4), 16);
    const g = Number.parseInt(normalized.slice(4, 6), 16);
    const b = Number.parseInt(normalized.slice(6, 8), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return { r, g, b };
  }
  return null;
};

export const rgbToHsl = (
  r: number,
  g: number,
  b: number,
): { h: number; s: number; l: number } => {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) {
    return { h: 0, s: 0, l };
  }

  const s = delta / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === rn) {
    h = ((gn - bn) / delta) % 6;
  } else if (max === gn) {
    h = (bn - rn) / delta + 2;
  } else {
    h = (rn - gn) / delta + 4;
  }
  h = Math.round(h * 60);
  if (h < 0) h += 360;

  return { h, s, l };
};

const toHexByte = (value: number) =>
  Math.round(clamp(value, 0, 255))
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();

export const hslToHex = (h: number, s: number, l: number): string => {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);

  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (hue < 60) {
    rPrime = c;
    gPrime = x;
  } else if (hue < 120) {
    rPrime = x;
    gPrime = c;
  } else if (hue < 180) {
    gPrime = c;
    bPrime = x;
  } else if (hue < 240) {
    gPrime = x;
    bPrime = c;
  } else if (hue < 300) {
    rPrime = x;
    bPrime = c;
  } else {
    rPrime = c;
    bPrime = x;
  }

  return `#${toHexByte((rPrime + m) * 255)}${toHexByte((gPrime + m) * 255)}${toHexByte((bPrime + m) * 255)}`;
};

/**
 * Derives a Hills-inspired dark tonal ambient palette from a hero poster's
 * dominant seed color. Keeps chroma restrained and lightness low so foreground
 * typography and poster artwork remain crisp while giving the entire Home page
 * a cohesive hue wash.
 */
export const deriveHomeAmbientPalette = (
  seedHex: string | null | undefined,
): HomeAmbientPalette => {
  const rgb = parseHexColor(seedHex);
  if (!rgb) return DEFAULT_HOME_AMBIENT_PALETTE;

  const { h, s } = rgbToHsl(rgb.r, rgb.g, rgb.b);
  if (s < 0.06) {
    return DEFAULT_HOME_AMBIENT_PALETTE;
  }

  const baseSaturation = clamp(s * 0.42, 0.14, 0.3);
  const midSaturation = clamp(s * 0.54, 0.18, 0.38);
  const glowSaturation = clamp(s * 0.64, 0.24, 0.46);
  const surfaceSaturation = clamp(s * 0.42, 0.14, 0.28);

  return {
    base: hslToHex(h, baseSaturation, 0.088),
    mid: hslToHex(h, midSaturation, 0.128),
    topGlow: hslToHex(h, glowSaturation, 0.175),
    surface: hslToHex(h, surfaceSaturation, 0.135),
    isDynamic: true,
  };
};
