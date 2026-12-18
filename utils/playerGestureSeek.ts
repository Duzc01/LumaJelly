export const HORIZONTAL_SWIPE_SEEK_CONSTANTS = {
  MIN_FULL_WIDTH_SPAN_SEC: 90,
  MAX_FULL_WIDTH_SPAN_SEC: 150,
  DURATION_SPAN_RATIO: 0.08,
  MIN_EFFECTIVE_WIDTH_PX: 320,
} as const;

export interface HorizontalSwipeSeekResult {
  targetSec: number;
  deltaSec: number;
  progressPercent: number;
}

/**
 * Hills / industry-standard horizontal swipe scrub sensitivity:
 * a full-screen-width horizontal drag spans 90s..150s (capped to video duration),
 * scaling gently at 8% of duration between those bounds so short clips, 24-min
 * episodes (~115s), and 2-hour movies (150s) all scrub with predictable precision.
 */
export function resolveHorizontalSwipeFullWidthSpanSec(
  durationSec: number,
): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 0;
  const {
    MIN_FULL_WIDTH_SPAN_SEC,
    MAX_FULL_WIDTH_SPAN_SEC,
    DURATION_SPAN_RATIO,
  } = HORIZONTAL_SWIPE_SEEK_CONSTANTS;
  const scaled = Math.min(
    MAX_FULL_WIDTH_SPAN_SEC,
    Math.max(MIN_FULL_WIDTH_SPAN_SEC, durationSec * DURATION_SPAN_RATIO),
  );
  return Math.min(durationSec, scaled);
}

export function calculateHorizontalSwipeSeek(params: {
  startPositionSec: number;
  deltaX: number;
  containerWidth: number;
  durationSec: number;
}): HorizontalSwipeSeekResult {
  const { startPositionSec, deltaX, containerWidth, durationSec } = params;
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return { targetSec: 0, deltaSec: 0, progressPercent: 0 };
  }

  const safeStart = Number.isFinite(startPositionSec)
    ? Math.max(0, Math.min(durationSec, startPositionSec))
    : 0;
  const safeDeltaX = Number.isFinite(deltaX) ? deltaX : 0;
  const effectiveWidth = Math.max(
    HORIZONTAL_SWIPE_SEEK_CONSTANTS.MIN_EFFECTIVE_WIDTH_PX,
    Number.isFinite(containerWidth) ? containerWidth : 0,
  );
  const fullWidthSpanSec = resolveHorizontalSwipeFullWidthSpanSec(durationSec);
  const rawDeltaSec = (safeDeltaX / effectiveWidth) * fullWidthSpanSec;
  const targetSec = Math.max(0, Math.min(durationSec, safeStart + rawDeltaSec));
  const deltaSec = targetSec - safeStart;
  const progressPercent = (targetSec / durationSec) * 100;

  return {
    targetSec,
    deltaSec,
    progressPercent,
  };
}

export function formatPlayerClockSeconds(totalSeconds: number): string {
  const clamped = Math.max(
    0,
    Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0),
  );
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const pad = (value: number) => value.toString().padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatSignedSeekDeltaSeconds(deltaSec: number): string {
  const rounded = Math.round(Number.isFinite(deltaSec) ? deltaSec : 0);
  const sign = rounded < 0 ? "-" : "+";
  const absSeconds = Math.abs(rounded);
  if (absSeconds < 60) {
    return `${sign}${absSeconds}s`;
  }
  const minutes = Math.floor(absSeconds / 60);
  const seconds = absSeconds % 60;
  return `${sign}${minutes}:${seconds.toString().padStart(2, "0")}`;
}
