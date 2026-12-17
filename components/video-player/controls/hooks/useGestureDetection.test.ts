import { act, renderHook } from "@testing-library/react-native";
import type { GestureResponderEvent } from "react-native";
import { CONTROLS_CONSTANTS } from "../constants";
import { useGestureDetection } from "./useGestureDetection";

const makeTouchEvent = (pageX: number, pageY: number) =>
  ({
    nativeEvent: { pageX, pageY },
  }) as unknown as GestureResponderEvent;

describe("useGestureDetection", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test("fires onDoubleTap on quick double-tap and chains subsequent taps immediately", async () => {
    const onTap = jest.fn();
    const onDoubleTap = jest.fn();

    const { result } = await renderHook(() =>
      useGestureDetection({
        onTap,
        onDoubleTap,
        windowWidth: 800,
        windowHeight: 400,
      }),
    );

    // First tap on right half
    await act(async () => {
      result.current.handleTouchStart(makeTouchEvent(650, 200));
      result.current.handleTouchEnd(makeTouchEvent(650, 200));
    });
    expect(onTap).not.toHaveBeenCalled();
    expect(onDoubleTap).not.toHaveBeenCalled();

    // Second tap within double-tap window triggers double-tap seek
    await act(async () => {
      jest.advanceTimersByTime(100);
      result.current.handleTouchStart(makeTouchEvent(650, 200));
      result.current.handleTouchEnd(makeTouchEvent(650, 200));
    });
    expect(onDoubleTap).toHaveBeenCalledTimes(1);
    expect(onDoubleTap).toHaveBeenLastCalledWith("right");
    expect(onTap).not.toHaveBeenCalled();

    // Third tap chains immediately without needing another pair
    await act(async () => {
      jest.advanceTimersByTime(150);
      result.current.handleTouchStart(makeTouchEvent(650, 200));
      result.current.handleTouchEnd(makeTouchEvent(650, 200));
    });
    expect(onDoubleTap).toHaveBeenCalledTimes(2);
    expect(onTap).not.toHaveBeenCalled();

    // Advancing past window does not retroactively trigger onTap
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(onTap).not.toHaveBeenCalled();
  });

  test("fires onTap after double-tap window on single tap, including near top/bottom edge", async () => {
    const onTap = jest.fn();
    const onDoubleTap = jest.fn();

    const { result } = await renderHook(() =>
      useGestureDetection({
        onTap,
        onDoubleTap,
        windowWidth: 800,
        windowHeight: 400,
      }),
    );

    // Tap near the top (inside old 15% exclusion zone, outside 28px drag strip)
    await act(async () => {
      result.current.handleTouchStart(makeTouchEvent(200, 12));
      result.current.handleTouchEnd(makeTouchEvent(200, 12));
      jest.advanceTimersByTime(CONTROLS_CONSTANTS.DOUBLE_TAP_WINDOW_MS + 10);
    });

    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onDoubleTap).not.toHaveBeenCalled();
  });

  test("ignores vertical drags that begin inside the 28px system edge strip", async () => {
    const onVerticalDragStart = jest.fn();

    const { result } = await renderHook(() =>
      useGestureDetection({
        onVerticalDragStart,
        windowWidth: 800,
        windowHeight: 400,
      }),
    );

    await act(async () => {
      result.current.handleTouchStart(makeTouchEvent(100, 10));
      result.current.handleTouchMove(makeTouchEvent(100, 80));
      result.current.handleTouchEnd(makeTouchEvent(100, 80));
    });

    expect(onVerticalDragStart).not.toHaveBeenCalled();
  });
});
