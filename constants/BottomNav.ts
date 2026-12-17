/** Height of the Hills-style flat floating capsule bottom navigation bar (dp/pt). */
export const FLOATING_TAB_BAR_HEIGHT = 56;

/** Full-capsule corner radius for the floating bottom navigation bar. */
export const FLOATING_TAB_BAR_RADIUS = FLOATING_TAB_BAR_HEIGHT / 2;

/** Gap between the bottom safe area edge and the floating capsule bar. */
export const FLOATING_TAB_BAR_BOTTOM_GAP = 10;

/** Horizontal inset from screen edges so the capsule floats instead of spanning edge-to-edge. */
export const FLOATING_TAB_BAR_HORIZONTAL_MARGIN = 18;

/** Maximum capsule width on tablets / wide mobile screens. */
export const FLOATING_TAB_BAR_MAX_WIDTH = 408;

/** Extra scroll bottom clearance above the floating capsule bar. */
export const FLOATING_TAB_BAR_CONTENT_GAP = 14;

/** Total vertical space reserved below scrollable content (excluding insets.bottom). */
export const FLOATING_TAB_BAR_CLEARANCE =
  FLOATING_TAB_BAR_HEIGHT +
  FLOATING_TAB_BAR_BOTTOM_GAP +
  FLOATING_TAB_BAR_CONTENT_GAP;

/** Gap between the bottom navigation bar and the MiniPlayerBar above it. */
export const FLOATING_MINI_PLAYER_GAP = 10;

/** Inner padding inside the floating capsule around tab items. */
export const FLOATING_TAB_BAR_PADDING_HORIZONTAL = 3;
export const FLOATING_TAB_BAR_PADDING_VERTICAL = 3;

/** Active tab pill corner radius inside the floating capsule. */
export const FLOATING_TAB_PILL_RADIUS =
  (FLOATING_TAB_BAR_HEIGHT - FLOATING_TAB_BAR_PADDING_VERTICAL * 2) / 2;

/** Visual styling tokens aligned with the flat dark-grey floating capsule bar. */
export const FLOATING_TAB_BAR_COLORS = {
  border: "rgba(255, 255, 255, 0.16)",
  iosLiquidGlassTint: "rgba(21, 21, 21, 0.84)",
  iosBlurOverlay: "rgba(21, 21, 21, 0.78)",
  androidBlurOverlay: "rgba(21, 21, 21, 0.82)",
  hyperosFlatOverlay: "rgba(21, 21, 21, 0.56)",
  fallbackBackdrop: "rgba(21, 21, 21, 0.96)",
  specularTop: "rgba(255, 255, 255, 0.06)",
  specularMid: "rgba(255, 255, 255, 0.01)",
  specularBottom: "rgba(255, 255, 255, 0.02)",
  activePillBackground: "rgba(255, 255, 255, 0.15)",
  activePillBorder: "transparent",
  activeForeground: "#FFFFFF",
  inactiveForeground: "rgba(255, 255, 255, 0.82)",
} as const;

/** Xiaomi HyperOS 4 Liquid Glass & HyperOS 1-3 MiBlur material defaults. */
export const HYPEROS_TAB_GLASS_DEFAULTS = {
  blurRadiusDp: 24,
  tintColorHex: "#CC151515",
  refractionIor: 1.0,
  lightIntensity: 0.0,
} as const;
