import { useCallback, useEffect, useRef, useState } from "react";
import {
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
} from "react-native-reanimated";

interface UseVideoTimeProps {
  progress: SharedValue<number>;
  max: SharedValue<number>;
  isSeeking: SharedValue<boolean>;
  /** Scopes the reported clock to the active item so in-place switches reset synchronously. */
  itemId?: string | null;
  /** Known duration for the active item, used as the initial remaining time before ticks arrive. */
  initialMaxMs?: number;
}

/**
 * Hook to manage video time display.
 * MPV player uses milliseconds for time values.
 */
export function useVideoTime({
  progress,
  max,
  isSeeking,
  itemId,
  initialMaxMs = 0,
}: UseVideoTimeProps) {
  const normalizedItemId = itemId ?? null;
  const safeInitialMax =
    Number.isFinite(initialMaxMs) && initialMaxMs > 0 ? initialMaxMs : 0;

  // Start at finite values (not Infinity) so the controls' first paint — before
  // the first progress/max update — never formats "Infinityh NaNm NaNs" or an
  // Invalid Date, and never starts inside the end-of-item countdown window.
  const [timeState, setTimeState] = useState(() => ({
    itemId: normalizedItemId,
    currentTime: 0,
    remainingTime: safeInitialMax,
  }));

  const activeItemIdRef = useRef<string | null>(normalizedItemId);
  activeItemIdRef.current = normalizedItemId;
  const initialMaxRef = useRef(safeInitialMax);
  initialMaxRef.current = safeInitialMax;
  const lastCurrentTimeRef = useRef(0);
  const lastRemainingTimeRef = useRef(safeInitialMax);

  useEffect(() => {
    const resetRemaining = initialMaxRef.current;
    lastCurrentTimeRef.current = 0;
    lastRemainingTimeRef.current = resetRemaining;
    setTimeState({
      itemId: normalizedItemId,
      currentTime: 0,
      remainingTime: resetRemaining,
    });
  }, [normalizedItemId]);

  const updateTimes = useCallback(
    (currentProgress: number, maxValue: number) => {
      // MPV uses milliseconds
      const current = currentProgress;
      const remaining = maxValue - currentProgress;

      // Only update state if the displayed time actually changed (avoid sub-second updates)
      const currentSeconds = Math.floor(current / 1000);
      const remainingSeconds = Math.floor(remaining / 1000);
      const lastCurrentSeconds = Math.floor(lastCurrentTimeRef.current / 1000);
      const lastRemainingSeconds = Math.floor(
        lastRemainingTimeRef.current / 1000,
      );

      if (
        currentSeconds !== lastCurrentSeconds ||
        remainingSeconds !== lastRemainingSeconds
      ) {
        setTimeState({
          itemId: activeItemIdRef.current,
          currentTime: current,
          remainingTime: remaining,
        });
        lastCurrentTimeRef.current = current;
        lastRemainingTimeRef.current = remaining;
      }
    },
    [],
  );

  useAnimatedReaction(
    () => ({
      progress: progress.value,
      max: max.value,
      isSeeking: isSeeking.value,
    }),
    (result) => {
      if (!result.isSeeking) {
        runOnJS(updateTimes)(result.progress, result.max);
      }
    },
    [updateTimes],
  );

  // Synchronously drop the outgoing item's final clock on the very first render
  // of an in-place episode switch, before effects or UI-thread reactions run.
  if (timeState.itemId !== normalizedItemId) {
    return {
      currentTime: 0,
      remainingTime: safeInitialMax,
    };
  }

  return {
    currentTime: timeState.currentTime,
    remainingTime: timeState.remainingTime,
  };
}
