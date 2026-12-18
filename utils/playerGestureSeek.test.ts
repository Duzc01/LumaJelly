import {
  calculateHorizontalSwipeSeek,
  formatPlayerClockSeconds,
  formatSignedSeekDeltaSeconds,
  resolveHorizontalSwipeFullWidthSpanSec,
} from "@/utils/playerGestureSeek";

describe("playerGestureSeek", () => {
  test("caps full-width seek span cleanly across short clips, episodes, and movies", () => {
    expect(resolveHorizontalSwipeFullWidthSpanSec(0)).toBe(0);
    expect(resolveHorizontalSwipeFullWidthSpanSec(45)).toBe(45);
    expect(resolveHorizontalSwipeFullWidthSpanSec(300)).toBe(90);
    expect(resolveHorizontalSwipeFullWidthSpanSec(1440)).toBeCloseTo(115.2, 2);
    expect(resolveHorizontalSwipeFullWidthSpanSec(2700)).toBe(150);
    expect(resolveHorizontalSwipeFullWidthSpanSec(7200)).toBe(150);
  });

  test("computes bounded target position and delta from horizontal drag", () => {
    // 2-hour movie, 800px wide landscape viewport: 200px (25% width) -> +37.5s
    const forward = calculateHorizontalSwipeSeek({
      startPositionSec: 600,
      deltaX: 200,
      containerWidth: 800,
      durationSec: 7200,
    });
    expect(forward.deltaSec).toBeCloseTo(37.5, 2);
    expect(forward.targetSec).toBeCloseTo(637.5, 2);
    expect(forward.progressPercent).toBeCloseTo((637.5 / 7200) * 100, 3);

    // Clamps cleanly at 0 and duration
    const clampedStart = calculateHorizontalSwipeSeek({
      startPositionSec: 10,
      deltaX: -400,
      containerWidth: 800,
      durationSec: 7200,
    });
    expect(clampedStart.targetSec).toBe(0);
    expect(clampedStart.deltaSec).toBe(-10);

    const clampedEnd = calculateHorizontalSwipeSeek({
      startPositionSec: 7190,
      deltaX: 400,
      containerWidth: 800,
      durationSec: 7200,
    });
    expect(clampedEnd.targetSec).toBe(7200);
    expect(clampedEnd.deltaSec).toBe(10);
  });

  test("formats player clock timestamps and signed seek deltas", () => {
    expect(formatPlayerClockSeconds(65)).toBe("01:05");
    expect(formatPlayerClockSeconds(3665)).toBe("1:01:05");
    expect(formatSignedSeekDeltaSeconds(0)).toBe("+0s");
    expect(formatSignedSeekDeltaSeconds(24.4)).toBe("+24s");
    expect(formatSignedSeekDeltaSeconds(-15)).toBe("-15s");
    expect(formatSignedSeekDeltaSeconds(95)).toBe("+1:35");
    expect(formatSignedSeekDeltaSeconds(-125)).toBe("-2:05");
  });
});
