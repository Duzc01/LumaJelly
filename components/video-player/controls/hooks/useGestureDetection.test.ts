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

  test("fires onDoubleTap on quick double-tap anywhere without chaining a third tap", async () => {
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

    // First tap
    await act(async () => {
      result.current.handleTouchStart(makeTouchEvent(400, 200));
      result.current.handleTouchEnd(makeTouchEvent(400, 200));
    });
    expect(onTap).not.toHaveBeenCalled();
    expect(onDoubleTap).not.toHaveBeenCalled();

    // Second tap within double-tap window triggers play/pause double-tap
    await act(async () => {
      jest.advanceTimersByTime(100);
      result.current.handleTouchStart(makeTouchEvent(415, 205));
      result.current.handleTouchEnd(makeTouchEvent(415, 205));
    });
    expect(onDoubleTap).toHaveBeenCalledTimes(1);
    expect(onTap).not.toHaveBeenCalled();

    // Third tap starts a fresh tap instead of chaining double-tap
    await act(async () => {
      jest.advanceTimersByTime(150);
      result.current.handleTouchStart(makeTouchEvent(415, 205));
      result.current.handleTouchEnd(makeTouchEvent(415, 205));
    });
    expect(onDoubleTap).toHaveBeenCalledTimes(1);

    // Advancing past window resolves that third tap as a normal single tap
    await act(async () => {
      jest.advanceTimersByTime(CONTROLS_CONSTANTS.DOUBLE_TAP_WINDOW_MS + 10);
    });
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  test("emits continuous horizontal drag lifecycle without duration cutoff", async () => {
    const onHorizontalDragStart = jest.fn();
    const onHorizontalDragMove = jest.fn();
    const onHorizontalDragEnd = jest.fn();
    const onTap = jest.fn();

    const { result } = await renderHook(() =>
      useGestureDetection({
        onHorizontalDragStart,
        onHorizontalDragMove,
        onHorizontalDragEnd,
        onTap,
        windowWidth: 800,
        windowHeight: 400,
      }),
    );

    await act(async () => {
      result.current.handleTouchStart(makeTouchEvent(200, 200));
      result.current.handleTouchMove(makeTouchEvent(240, 202));
      jest.advanceTimersByTime(1500);
      result.current.handleTouchMove(makeTouchEvent(360, 204));
      result.current.handleTouchEnd(makeTouchEvent(360, 204));
    });

    expect(onHorizontalDragStart).toHaveBeenCalledTimes(1);
    expect(onHorizontalDragMove).toHaveBeenLastCalledWith(160, 360);
    expect(onHorizontalDragEnd).toHaveBeenCalledWith(160);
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
