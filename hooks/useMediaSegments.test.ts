import { act, renderHook } from "@testing-library/react-native";
import type { MediaTimeSegment } from "@/providers/Downloads/types";
import type { SegmentBuckets } from "@/utils/segments";
import { useMediaSegments } from "./useMediaSegments";

jest.mock("@/utils/atoms/settings", () =>
  jest.requireActual("@/test-utils/settings").makeSettingsModule(),
);

type Props = Parameters<typeof useMediaSegments>[0];

const segment = (startTime: number, endTime: number): MediaTimeSegment => ({
  startTime,
  endTime,
  text: "Intro",
});

const buckets = (overrides: Partial<SegmentBuckets> = {}): SegmentBuckets => ({
  introSegments: [],
  creditSegments: [],
  recapSegments: [],
  commercialSegments: [],
  previewSegments: [],
  ...overrides,
});

const baseProps = (): Props => ({
  segments: buckets(),
  currentTime: 0,
  maxMs: 600_000,
  seek: jest.fn(),
  play: jest.fn(),
  isPlaying: false,
});

describe("useMediaSegments", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test("hides the skip pill on the tap even while the playhead is still inside the segment", async () => {
    const seek = jest.fn();
    const segments = buckets({ introSegments: [segment(5, 30)] });
    const { result, rerender } = await renderHook(
      (props: Props) => useMediaSegments(props),
      {
        initialProps: {
          ...baseProps(),
          segments,
          currentTime: 10_000,
          seek,
        },
      },
    );
    expect(result.current.activeSegment?.type).toBe("Intro");
    expect(result.current.showSkipButton).toBe(true);

    await act(() => {
      result.current.skipActiveSegment();
    });
    expect(seek).toHaveBeenCalledWith(30_000);
    expect(result.current.activeSegment).toBeNull();
    expect(result.current.showSkipButton).toBe(false);

    // A non-exact seek can land on a keyframe short of the segment end, so the
    // player keeps reporting a position inside the intro; the pill must stay
    // hidden instead of reappearing on the next position tick.
    await rerender({
      ...baseProps(),
      segments,
      currentTime: 27_000,
      seek,
    });
    expect(result.current.activeSegment).toBeNull();
    expect(result.current.showSkipButton).toBe(false);

    // A transcode can also bounce the position back into the segment after
    // leaving it: the dismissal belongs to the whole item, not one position.
    await rerender({
      ...baseProps(),
      segments,
      currentTime: 40_000,
      seek,
    });
    await rerender({
      ...baseProps(),
      segments,
      currentTime: 27_000,
      seek,
    });
    expect(result.current.activeSegment).toBeNull();
  });

  test("shows the pill again when the next item brings a new segment list with the same intro range", async () => {
    const intro = [segment(5, 30)];
    const { result, rerender } = await renderHook(
      (props: Props) => useMediaSegments(props),
      {
        initialProps: {
          ...baseProps(),
          segments: buckets({ introSegments: intro }),
          currentTime: 10_000,
        },
      },
    );
    await act(() => {
      result.current.skipActiveSegment();
    });
    expect(result.current.activeSegment).toBeNull();

    await rerender({
      ...baseProps(),
      segments: buckets({ introSegments: [segment(5, 30)] }),
      currentTime: 10_000,
    });
    expect(result.current.activeSegment?.type).toBe("Intro");
    expect(result.current.showSkipButton).toBe(true);
  });

  test("hides an outro pill even when the clamped skip target is behind the playhead", async () => {
    const seek = jest.fn();
    const segments = buckets({
      creditSegments: [{ startTime: 80, endTime: 120, text: "Credits" }],
    });
    const { result } = await renderHook(
      (props: Props) => useMediaSegments(props),
      {
        initialProps: {
          ...baseProps(),
          segments,
          currentTime: 117_000,
          maxMs: 118_000,
          seek,
        },
      },
    );
    expect(result.current.isOutroActive).toBe(true);

    await act(() => {
      result.current.skipOutro();
    });

    // The outro overshoots the file end and its clamped target is already
    // behind the playhead, so nothing is seeked; the pill still goes away.
    expect(seek).not.toHaveBeenCalled();
    expect(result.current.activeSegment).toBeNull();
    expect(result.current.isOutroActive).toBe(false);
  });
});
