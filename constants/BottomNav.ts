/** Height of the floating Hills-style capsule bottom navigation bar (dp/pt). */
export const FLOATING_TAB_BAR_HEIGHT = 62;

/** Full-capsule corner radius for the floating bottom navigation bar. */
export const FLOATING_TAB_BAR_RADIUS = FLOATING_TAB_BAR_HEIGHT / 2;

/** Gap between the bottom safe area edge and the floating capsule bar. */
export const FLOATING_TAB_BAR_BOTTOM_GAP = 10;

/** Horizontal margin from screen edges on phones. */
export const FLOATING_TAB_BAR_HORIZONTAL_MARGIN = 20;

/** Maximum capsule width on tablets / wide mobile screens. */
export const FLOATING_TAB_BAR_MAX_WIDTH = 420;

/** Extra scroll bottom clearance above the floating capsule bar. */
export const FLOATING_TAB_BAR_CONTENT_GAP = 16;

/** Total vertical space reserved below scrollable content (excluding insets.bottom). */
export const FLOATING_TAB_BAR_CLEARANCE =
  FLOATING_TAB_BAR_HEIGHT +
  FLOATING_TAB_BAR_BOTTOM_GAP +
  FLOATING_TAB_BAR_CONTENT_GAP;

/** Gap between the floating capsule bar and the MiniPlayerBar above it. */
export const FLOATING_MINI_PLAYER_GAP = 10;

/** Inner padding inside the floating capsule around tab pills. */
export const FLOATING_TAB_BAR_PADDING_HORIZONTAL = 6;
export const FLOATING_TAB_BAR_PADDING_VERTICAL = 5;

/** Active tab pill corner radius inside the capsule. */
export const FLOATING_TAB_PILL_RADIUS =
  (FLOATING_TAB_BAR_HEIGHT - FLOATING_TAB_BAR_PADDING_VERTICAL * 2) / 2;

/** Visual styling tokens aligned with Hills' dark frosted/liquid glass bar. */
export const FLOATING_TAB_BAR_COLORS = {
  border: "rgba(255, 255, 255, 0.16)",
  iosLiquidGlassTint: "rgba(18, 20, 28, 0.42)",
  iosBlurOverlay: "rgba(16, 18, 26, 0.36)",
  androidBlurOverlay: "rgba(16, 18, 26, 0.48)",
  fallbackBackdrop: "rgba(20, 22, 30, 0.86)",
  activePillBackground: "rgba(255, 255, 255, 0.18)",
  activePillBorder: "rgba(255, 255, 255, 0.26)",
  activeForeground: "#FFFFFF",
  inactiveForeground: "rgba(255, 255, 255, 0.72)",
} as const;

/** Xiaomi HyperOS 4 Liquid Glass & HyperOS 1-3 MiBlur material defaults. */
export const HYPEROS_TAB_GLASS_DEFAULTS = {
  blurRadiusDp: 36,
  tintColorHex: "#6B14161E",
  refractionIor: 1.65,
  lightIntensity: 0.34,
} as const;
