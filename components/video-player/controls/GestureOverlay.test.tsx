import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { SharedValue } from "react-native-reanimated";
import { GestureOverlay } from "@/components/video-player/controls/GestureOverlay";
import { makeSharedValue } from "@/test-utils/reanimated";

jest.mock(
  "react-native-safe-area-context",
  () => jest.requireActual("react-native-safe-area-context/jest/mock").default,
);
jest.mock("@/hooks/useHaptic", () => ({
  useHaptic: () => jest.fn(),
}));
jest.mock("@/utils/atoms/settings", () => ({
  useSettings: () => ({
    settings: {
      enableLeftSideBrightnessSwipe: true,
      enableRightSideVolumeSwipe: true,
      enableHoldToSpeed: true,
      holdToSpeedRate: 2,
      forwardSkipTime: 30,
      rewindSkipTime: 10,
    },
  }),
}));
jest.mock(
  "@/components/video-player/controls/hooks/useVolumeAndBrightness",
  () => ({
    useVolumeAndBrightness: () => ({
      startVolumeDrag: jest.fn(),
      updateVolumeDrag: jest.fn(),
      endVolumeDrag: jest.fn(),
      startBrightnessDrag: jest.fn(),
      updateBrightnessDrag: jest.fn(),
      endBrightnessDrag: jest.fn(),
    }),
  }),
);

const touchEvent = (pageX: number, pageY: number) => ({
  nativeEvent: { pageX, pageY },
});

describe("GestureOverlay", () => {
  let originalRaf: typeof global.requestAnimationFrame;

  beforeEach(() => {
    jest.useFakeTimers();
    originalRaf = global.requestAnimationFrame;
    global.requestAnimationFrame = (callback: FrameRequestCallback) => {
      callback(0);
      return 0;
    };
  });

  afterEach(() => {
    global.requestAnimationFrame = originalRaf;
    jest.useRealTimers();
  });

  test("double-tap anywhere toggles play/pause without toggling controls", async () => {
    const onToggleControls = jest.fn();
    const onTogglePlay = jest.fn();

    await render(
      <GestureOverlay
        showControls={false}
        onToggleControls={onToggleControls}
        onTogglePlay={onTogglePlay}
        isPlaying={true}
        durationMs={7_200_000}
      />,
    );

    const surface = screen.getByTestId("gesture-overlay-surface");
    await act(async () => {
      fireEvent(surface, "touchStart", touchEvent(200, 200));
      fireEvent(surface, "touchEnd", touchEvent(200, 200));
      jest.advanceTimersByTime(100);
      fireEvent(surface, "touchStart", touchEvent(210, 205));
      fireEvent(surface, "touchEnd", touchEvent(210, 205));
      jest.advanceTimersByTime(300);
    });

    expect(onTogglePlay).toHaveBeenCalledTimes(1);
    expect(onToggleControls).not.toHaveBeenCalled();
    expect(screen.getByTestId("gesture-play-pause-hud")).toBeTruthy();
  });

  test("single tap toggles controls after double-tap window expires", async () => {
    const onToggleControls = jest.fn();
    const onTogglePlay = jest.fn();

    await render(
      <GestureOverlay
        showControls={false}
        onToggleControls={onToggleControls}
        onTogglePlay={onTogglePlay}
        durationMs={7_200_000}
      />,
    );

    const surface = screen.getByTestId("gesture-overlay-surface");
    await act(async () => {
      fireEvent(surface, "touchStart", touchEvent(200, 200));
      fireEvent(surface, "touchEnd", touchEvent(200, 200));
      jest.advanceTimersByTime(300);
    });

    expect(onToggleControls).toHaveBeenCalledTimes(1);
    expect(onTogglePlay).not.toHaveBeenCalled();
  });

  test("horizontal drag scrubs smoothly and commits target position on release", async () => {
    const onToggleControls = jest.fn();
    const onScrubStart = jest.fn();
    const onScrubMove = jest.fn();
    const onScrubEnd = jest.fn();
    const progress = makeSharedValue(600_000) as unknown as SharedValue<number>; // 10:00

    await render(
      <GestureOverlay
        showControls={false}
        onToggleControls={onToggleControls}
        progress={progress}
        durationMs={7_200_000}
        onHorizontalScrubStart={onScrubStart}
        onHorizontalScrubMove={onScrubMove}
        onHorizontalScrubEnd={onScrubEnd}
      />,
    );

    const surface = screen.getByTestId("gesture-overlay-surface");
    await act(async () => {
      fireEvent(surface, "touchStart", touchEvent(150, 200));
      fireEvent(surface, "touchMove", touchEvent(250, 202));
    });
    expect(onScrubStart).toHaveBeenCalledTimes(1);
    expect(onScrubMove).toHaveBeenCalled();
    expect(screen.getByTestId("gesture-scrub-hud")).toBeTruthy();

    await act(async () => {
      fireEvent(surface, "touchEnd", touchEvent(350, 202));
    });
    expect(onScrubEnd).toHaveBeenCalledTimes(1);
    const finalMs = onScrubEnd.mock.calls[0][0];
    expect(finalMs).toBeGreaterThan(600_000);
    expect(finalMs).toBeLessThan(700_000);
    expect(onToggleControls).not.toHaveBeenCalled();
  });

  test("preserves long-press hold-to-speed gesture", async () => {
    const onHoldSpeedStart = jest.fn();
    const onHoldSpeedEnd = jest.fn();

    await render(
      <GestureOverlay
        showControls={false}
        onToggleControls={jest.fn()}
        onHoldSpeedStart={onHoldSpeedStart}
        onHoldSpeedEnd={onHoldSpeedEnd}
        isPlaying={true}
        durationMs={7_200_000}
      />,
    );

    const surface = screen.getByTestId("gesture-overlay-surface");
    await act(async () => {
      fireEvent(surface, "touchStart", touchEvent(200, 200));
      jest.advanceTimersByTime(550);
    });
    expect(onHoldSpeedStart).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent(surface, "touchEnd", touchEvent(200, 200));
    });
    expect(onHoldSpeedEnd).toHaveBeenCalledTimes(1);
  });
});
