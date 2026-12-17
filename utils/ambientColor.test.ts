import {
  DEFAULT_HOME_AMBIENT_PALETTE,
  deriveHomeAmbientPalette,
  hslToHex,
  parseHexColor,
  rgbToHsl,
} from "./ambientColor";

describe("ambientColor", () => {
  it("falls back to default dark palette for null or invalid seed values", () => {
    expect(deriveHomeAmbientPalette(null)).toEqual(
      DEFAULT_HOME_AMBIENT_PALETTE,
    );
    expect(deriveHomeAmbientPalette("")).toEqual(DEFAULT_HOME_AMBIENT_PALETTE);
    expect(deriveHomeAmbientPalette("not-a-color")).toEqual(
      DEFAULT_HOME_AMBIENT_PALETTE,
    );
  });

  it("falls back to default palette for near-achromatic grayscale seeds", () => {
    expect(deriveHomeAmbientPalette("#808080")).toEqual(
      DEFAULT_HOME_AMBIENT_PALETTE,
    );
    expect(deriveHomeAmbientPalette("#F5F5F5")).toEqual(
      DEFAULT_HOME_AMBIENT_PALETTE,
    );
    expect(deriveHomeAmbientPalette("#121212")).toEqual(
      DEFAULT_HOME_AMBIENT_PALETTE,
    );
  });

  it("derives distinct dark tonal shades preserving poster hue", () => {
    const bluePalette = deriveHomeAmbientPalette("#2B6CB0");
    const warmPalette = deriveHomeAmbientPalette("#C53030");

    expect(bluePalette.isDynamic).toBe(true);
    expect(warmPalette.isDynamic).toBe(true);
    expect(bluePalette.base).not.toBe(warmPalette.base);
    expect(bluePalette.topGlow).not.toBe(bluePalette.base);

    const blueBaseRgb = parseHexColor(bluePalette.base)!;
    const blueMidRgb = parseHexColor(bluePalette.mid)!;
    const blueGlowRgb = parseHexColor(bluePalette.topGlow)!;
    const warmBaseRgb = parseHexColor(warmPalette.base)!;

    expect(blueBaseRgb.b).toBeGreaterThan(blueBaseRgb.r);
    expect(warmBaseRgb.r).toBeGreaterThan(warmBaseRgb.b);

    const blueBaseHsl = rgbToHsl(blueBaseRgb.r, blueBaseRgb.g, blueBaseRgb.b);
    const blueMidHsl = rgbToHsl(blueMidRgb.r, blueMidRgb.g, blueMidRgb.b);
    const blueGlowHsl = rgbToHsl(blueGlowRgb.r, blueGlowRgb.g, blueGlowRgb.b);
    expect(blueBaseHsl.l).toBeLessThan(0.15);
    expect(blueMidHsl.l).toBeGreaterThan(blueBaseHsl.l);
    expect(blueGlowHsl.l).toBeGreaterThan(blueMidHsl.l);
    expect(blueGlowHsl.l).toBeLessThan(0.24);
  });

  it("parses 3-digit, 6-digit, and 8-digit hex inputs", () => {
    expect(parseHexColor("#f0a")).toEqual({ r: 255, g: 0, b: 170 });
    expect(parseHexColor("#112233")).toEqual({ r: 17, g: 34, b: 51 });
    expect(parseHexColor("#FF112233")).toEqual({ r: 17, g: 34, b: 51 });
    expect(hslToHex(0, 1, 0.5)).toBe("#FF0000");
  });
});
