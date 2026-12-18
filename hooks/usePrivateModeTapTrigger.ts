import { useCallback, useEffect, useRef } from "react";

export const PRIVATE_UNLOCK_TAP_COUNT = 7;
export const PRIVATE_UNLOCK_RESET_MS = 2500;

export function usePrivateModeTapTrigger(onToggle: () => void): () => void {
  const tapCountRef = useRef(0);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onToggleRef = useRef(onToggle);
  onToggleRef.current = onToggle;

  const clearResetTimer = useCallback(() => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearResetTimer, [clearResetTimer]);

  return useCallback(() => {
    clearResetTimer();
    const nextCount = tapCountRef.current + 1;
    if (nextCount >= PRIVATE_UNLOCK_TAP_COUNT) {
      tapCountRef.current = 0;
      onToggleRef.current();
      return;
    }
    tapCountRef.current = nextCount;
    resetTimerRef.current = setTimeout(() => {
      tapCountRef.current = 0;
      resetTimerRef.current = null;
    }, PRIVATE_UNLOCK_RESET_MS);
  }, [clearResetTimer]);
}
