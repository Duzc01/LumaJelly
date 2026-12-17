/** Height of the Hills-style flat floating capsule bottom navigation bar (dp/pt). */
export const FLOATING_TAB_BAR_HEIGHT = 60;

/** Full-capsule corner radius for the floating bottom navigation bar. */
export const FLOATING_TAB_BAR_RADIUS = FLOATING_TAB_BAR_HEIGHT / 2;

/** Gap between the bottom safe area edge and the floating capsule bar. */
export const FLOATING_TAB_BAR_BOTTOM_GAP = 10;

/** Horizontal inset from screen edges so the capsule floats instead of spanning edge-to-edge. */
export const FLOATING_TAB_BAR_HORIZONTAL_MARGIN = 22;

/** Maximum capsule width on tablets / wide mobile screens. */
export const FLOATING_TAB_BAR_MAX_WIDTH = 392;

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
export const FLOATING_TAB_BAR_PADDING_HORIZONTAL = 6;
export const FLOATING_TAB_BAR_PADDING_VERTICAL = 5;

/** Active tab pill corner radius inside the floating capsule. */
export const FLOATING_TAB_PILL_RADIUS =
  (FLOATING_TAB_BAR_HEIGHT - FLOATING_TAB_BAR_PADDING_VERTICAL * 2) / 2;

/** Visual styling tokens aligned with Hills' flat dark floating capsule bar. */
export const FLOATING_TAB_BAR_COLORS = {
  border: "rgba(255, 255, 255, 0.14)",
  iosLiquidGlassTint: "rgba(22, 24, 30, 0.62)",
  iosBlurOverlay: "rgba(20, 22, 28, 0.68)",
  androidBlurOverlay: "rgba(22, 24, 30, 0.78)",
  fallbackBackdrop: "rgba(22, 24, 30, 0.94)",
  specularTop: "rgba(255, 255, 255, 0.06)",
  specularMid: "rgba(255, 255, 255, 0.01)",
  specularBottom: "rgba(255, 255, 255, 0.02)",
  activePillBackground: "rgba(255, 255, 255, 0.16)",
  activePillBorder: "transparent",
  activeForeground: "#FFFFFF",
  inactiveForeground: "rgba(255, 255, 255, 0.62)",
} as const;

/** Xiaomi HyperOS 4 Liquid Glass & HyperOS 1-3 MiBlur material defaults. */
export const HYPEROS_TAB_GLASS_DEFAULTS = {
  blurRadiusDp: 26,
  tintColorHex: "#B8181A20",
  refractionIor: 1.45,
  lightIntensity: 0.25,
} as const;
