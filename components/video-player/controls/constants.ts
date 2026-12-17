export const CONTROLS_CONSTANTS = {
  TIMEOUT: 4000,
  SCRUB_INTERVAL_MS: 30 * 1000, // 30 seconds in ms
  SCRUB_INTERVAL_TICKS: 10 * 10000000, // 10 seconds in ticks
  TILE_WIDTH: 150,
  PROGRESS_UNIT_MS: 1000, // 1 second in ms
  PROGRESS_UNIT_TICKS: 10000000, // 1 second in ticks
  LONG_PRESS_INITIAL_SEEK: 30,
  LONG_PRESS_ACCELERATION: 1.2,
  LONG_PRESS_MAX_ACCELERATION: 4,
  LONG_PRESS_INTERVAL: 300,
  HOLD_SPEED_DELAY: 500,
  HOLD_SPEED_DIM_OPACITY: 0.2,
  HOLD_SPEED_DIM_DURATION: 300,
  CONTROLS_SCRIM_OPACITY: 0.18,
  SLIDER_DEBOUNCE_MS: 3,
  // Double-tap seek chaining window and edge dead zone (matches Hills / native chrome).
  DOUBLE_TAP_WINDOW_MS: 240,
  DOUBLE_TAP_CHAIN_RESET_MS: 850,
  EDGE_DRAG_DEAD_ZONE_PX: 28,
  // Progress ticks arrive at most once per second, so the last one before EOF
  // can land anywhere inside the final second — 1.5s guarantees it's caught.
  STILL_WATCHING_EOF_WINDOW_MS: 1500,
} as const;

// Hills dark-glass palette (cool slate surfaces + 0.5dp white 10% hairline borders).
export const PLAYER_THEME = {
  SURFACE: "rgba(28, 33, 40, 0.60)",
  SURFACE_HOVER: "rgba(43, 49, 57, 0.72)",
  SURFACE_PRESSED: "rgba(52, 59, 67, 0.78)",
  SURFACE_STRONG: "rgba(24, 29, 37, 0.88)",
  BORDER: "rgba(255, 255, 255, 0.10)",
  BORDER_SUBTLE: "rgba(255, 255, 255, 0.04)",
  TEXT_PRIMARY: "#F5F7FA",
  TEXT_SECONDARY: "#BBC1C9",
  TEXT_MUTED: "#CBD5E1",
  ACCENT: "#9334E9",
  ACCENT_SOFT: "rgba(147, 52, 233, 0.26)",
  DANGER: "#EF9298",
  TRACK_BG: "rgba(255, 255, 255, 0.22)",
  TRACK_CACHE: "rgba(255, 255, 255, 0.40)",
  TRACK_FILL: "#F5F7FA",
  SCRIM_TOP: "rgba(11, 17, 24, 0.68)",
  SCRIM_BOTTOM: "rgba(11, 17, 24, 0.78)",
} as const;

export const SPEED_STEP = 0.25;
export const SPEED_MIN = 0.5;
export const SPEED_MAX = 3.0;
export const SPEED_PRESETS = [3.0, 2.0, 1.5, 1.25, 1.0, 0.75, 0.5] as const;

// Dynamic skip-button clearance above bottom safe area (aligns with Hills oz7).
export const SKIP_OVERLAY_OFFSET = {
  HIDDEN: 20,
  VISIBLE_LANDSCAPE: 92,
  VISIBLE_PORTRAIT: 128,
} as const;

export const ICON_SIZES = {
  HEADER: 21,
  CENTER: 40,
  BOTTOM: 21,
} as const;

export const HEADER_LAYOUT = {
  CONTAINER_PADDING: 12,
} as const;
