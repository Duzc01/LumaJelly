import { useCallback, useEffect, useRef, useState } from "react";

export const SLEEP_TIMER_PRESETS = [15, 30, 45, 60, 90, 120] as const;

const SLEEP_TICK_INTERVAL_MS = 15_000;

export interface SleepTimerState {
  selectedMinutes: number | null;
  remainingMinutes: number | null;
  setSleepTimer: (minutes: number) => void;
  cancelSleepTimer: () => void;
}

export function useSleepTimer(onExpire: () => void): SleepTimerState {
  const [selectedMinutes, setSelectedMinutes] = useState<number | null>(null);
  const [deadlineMs, setDeadlineMs] = useState<number | null>(null);
  const [remainingMinutes, setRemainingMinutes] = useState<number | null>(null);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  const cancelSleepTimer = useCallback(() => {
    setSelectedMinutes(null);
    setDeadlineMs(null);
    setRemainingMinutes(null);
  }, []);

  const setSleepTimer = useCallback((minutes: number) => {
    if (!Number.isFinite(minutes) || minutes <= 0) {
      setSelectedMinutes(null);
      setDeadlineMs(null);
      setRemainingMinutes(null);
      return;
    }
    const now = Date.now();
    setSelectedMinutes(minutes);
    setDeadlineMs(now + minutes * 60_000);
    setRemainingMinutes(minutes);
  }, []);

  useEffect(() => {
    if (deadlineMs === null) {
      setRemainingMinutes(null);
      return;
    }
    const remainingMs = Math.max(0, deadlineMs - Date.now());
    const expireTimer = setTimeout(() => {
      setSelectedMinutes(null);
      setDeadlineMs(null);
      setRemainingMinutes(null);
      onExpireRef.current();
    }, remainingMs);

    const updateRemaining = () => {
      const leftMs = Math.max(0, deadlineMs - Date.now());
      setRemainingMinutes(Math.max(1, Math.ceil(leftMs / 60_000)));
    };
    updateRemaining();
    const tick = setInterval(updateRemaining, SLEEP_TICK_INTERVAL_MS);

    return () => {
      clearTimeout(expireTimer);
      clearInterval(tick);
    };
  }, [deadlineMs]);

  return {
    selectedMinutes,
    remainingMinutes,
    setSleepTimer,
    cancelSleepTimer,
  };
}
