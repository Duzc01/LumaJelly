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
  border: "rgba(255, 255, 255, 0.24)",
  iosLiquidGlassTint: "rgba(38, 42, 54, 0.44)",
  iosBlurOverlay: "rgba(30, 33, 44, 0.44)",
  androidBlurOverlay: "rgba(32, 36, 48, 0.56)",
  fallbackBackdrop: "rgba(30, 33, 43, 0.90)",
  specularTop: "rgba(255, 255, 255, 0.14)",
  specularMid: "rgba(255, 255, 255, 0.03)",
  specularBottom: "rgba(255, 255, 255, 0.06)",
  activePillBackground: "rgba(255, 255, 255, 0.20)",
  activePillBorder: "rgba(255, 255, 255, 0.30)",
  activeForeground: "#FFFFFF",
  inactiveForeground: "rgba(255, 255, 255, 0.72)",
} as const;

/** Xiaomi HyperOS 4 Liquid Glass & HyperOS 1-3 MiBlur material defaults. */
export const HYPEROS_TAB_GLASS_DEFAULTS = {
  blurRadiusDp: 30,
  tintColorHex: "#662C303D",
  refractionIor: 1.78,
  lightIntensity: 0.68,
} as const;
