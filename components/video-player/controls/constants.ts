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
  CONTROLS_SCRIM_OPACITY: 0.22,
  SLIDER_DEBOUNCE_MS: 3,
  // Progress ticks arrive at most once per second, so the last one before EOF
  // can land anywhere inside the final second — 1.5s guarantees it's caught.
  STILL_WATCHING_EOF_WINDOW_MS: 1500,
} as const;

export const PLAYER_THEME = {
  SURFACE: "rgba(18, 18, 22, 0.72)",
  SURFACE_STRONG: "rgba(18, 18, 22, 0.86)",
  BORDER: "rgba(255, 255, 255, 0.14)",
  ACCENT: "#9334E9",
  ACCENT_SOFT: "rgba(147, 52, 233, 0.28)",
  TEXT_MUTED: "rgba(255, 255, 255, 0.72)",
  TRACK_BG: "rgba(255, 255, 255, 0.24)",
  TRACK_CACHE: "rgba(255, 255, 255, 0.42)",
  TRACK_FILL: "#FFFFFF",
  SCRIM_TOP: "rgba(0, 0, 0, 0.68)",
  SCRIM_BOTTOM: "rgba(0, 0, 0, 0.76)",
} as const;

export const SPEED_STEP = 0.25;
export const SPEED_MIN = 0.25;
export const SPEED_MAX = 2.0;

export const ICON_SIZES = {
  HEADER: 22,
  CENTER: 40,
  BOTTOM: 21,
} as const;

export const HEADER_LAYOUT = {
  CONTAINER_PADDING: 12,
} as const;
