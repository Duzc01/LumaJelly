import { act, renderHook } from "@testing-library/react-native";
import { SLEEP_TIMER_PRESETS, useSleepTimer } from "./useSleepTimer";

describe("useSleepTimer", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-18T12:00:00Z"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test("exposes expected presets and starts inactive", async () => {
    expect(SLEEP_TIMER_PRESETS).toEqual([15, 30, 45, 60, 90, 120]);
    const onExpire = jest.fn();
    const { result } = await renderHook(() => useSleepTimer(onExpire));

    expect(result.current.selectedMinutes).toBeNull();
    expect(result.current.remainingMinutes).toBeNull();
    expect(onExpire).not.toHaveBeenCalled();
  });

  test("counts down remaining minutes and fires onExpire when elapsed", async () => {
    const onExpire = jest.fn();
    const { result } = await renderHook(() => useSleepTimer(onExpire));

    await act(async () => {
      result.current.setSleepTimer(15);
    });
    expect(result.current.selectedMinutes).toBe(15);
    expect(result.current.remainingMinutes).toBe(15);

    await act(async () => {
      jest.advanceTimersByTime(5 * 60_000);
    });
    expect(result.current.remainingMinutes).toBe(10);
    expect(onExpire).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(10 * 60_000);
    });
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(result.current.selectedMinutes).toBeNull();
    expect(result.current.remainingMinutes).toBeNull();
  });

  test("cancelSleepTimer clears timer without calling onExpire", async () => {
    const onExpire = jest.fn();
    const { result } = await renderHook(() => useSleepTimer(onExpire));

    await act(async () => {
      result.current.setSleepTimer(30);
    });
    await act(async () => {
      result.current.cancelSleepTimer();
    });
    await act(async () => {
      jest.advanceTimersByTime(60 * 60_000);
    });

    expect(onExpire).not.toHaveBeenCalled();
    expect(result.current.selectedMinutes).toBeNull();
    expect(result.current.remainingMinutes).toBeNull();
  });
});
