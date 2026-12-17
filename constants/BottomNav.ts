/** Height of the flat Hills-style bottom navigation bar content row (dp/pt). */
export const FLOATING_TAB_BAR_HEIGHT = 60;

/** Flat full-width bottom navigation bar has zero outer corner radius. */
export const FLOATING_TAB_BAR_RADIUS = 0;

/** Docked flush to the bottom edge (safe-area inset lives inside the bar). */
export const FLOATING_TAB_BAR_BOTTOM_GAP = 0;

/** Full-width edge-to-edge bar has zero outer horizontal margin. */
export const FLOATING_TAB_BAR_HORIZONTAL_MARGIN = 0;

/** Maximum inner tab-row spread on tablets / wide mobile screens. */
export const FLOATING_TAB_BAR_MAX_WIDTH = 560;

/** Extra scroll bottom clearance above the flat bottom navigation bar. */
export const FLOATING_TAB_BAR_CONTENT_GAP = 14;

/** Total vertical space reserved below scrollable content (excluding insets.bottom). */
export const FLOATING_TAB_BAR_CLEARANCE =
  FLOATING_TAB_BAR_HEIGHT +
  FLOATING_TAB_BAR_BOTTOM_GAP +
  FLOATING_TAB_BAR_CONTENT_GAP;

/** Gap between the bottom navigation bar and the MiniPlayerBar above it. */
export const FLOATING_MINI_PLAYER_GAP = 10;

/** Inner padding inside the flat bottom navigation bar. */
export const FLOATING_TAB_BAR_PADDING_HORIZONTAL = 8;
export const FLOATING_TAB_BAR_PADDING_VERTICAL = 6;

/** Hills-style flat icon indicator pill dimensions for the active tab. */
export const FLOATING_TAB_PILL_WIDTH = 56;
export const FLOATING_TAB_PILL_HEIGHT = 30;
export const FLOATING_TAB_PILL_RADIUS = FLOATING_TAB_PILL_HEIGHT / 2;

/** Visual styling tokens aligned with Hills' flat dark bottom navigation bar. */
export const FLOATING_TAB_BAR_COLORS = {
  border: "rgba(255, 255, 255, 0.08)",
  iosLiquidGlassTint: "rgba(18, 19, 23, 0.72)",
  iosBlurOverlay: "rgba(16, 17, 20, 0.76)",
  androidBlurOverlay: "rgba(18, 19, 23, 0.84)",
  fallbackBackdrop: "rgba(18, 19, 23, 0.96)",
  specularTop: "rgba(255, 255, 255, 0.06)",
  specularMid: "rgba(255, 255, 255, 0.01)",
  specularBottom: "rgba(255, 255, 255, 0.02)",
  activePillBackground: "rgba(255, 255, 255, 0.14)",
  activePillBorder: "transparent",
  activeForeground: "#FFFFFF",
  inactiveForeground: "rgba(255, 255, 255, 0.56)",
} as const;

/** Xiaomi HyperOS 4 Liquid Glass & HyperOS 1-3 MiBlur material defaults. */
export const HYPEROS_TAB_GLASS_DEFAULTS = {
  blurRadiusDp: 26,
  tintColorHex: "#CC14161B",
  refractionIor: 1.45,
  lightIntensity: 0.25,
} as const;
