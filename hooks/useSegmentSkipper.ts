import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MediaTimeSegment } from "@/providers/Downloads/types";
import { SegmentSkipMode, useSettings } from "@/utils/atoms/settings";
import { useHaptic } from "./useHaptic";

export type SegmentType =
  | "Intro"
  | "Outro"
  | "Recap"
  | "Commercial"
  | "Preview";

const SEGMENT_TO_SETTING: Record<
  SegmentType,
  "skipIntro" | "skipOutro" | "skipRecap" | "skipCommercial" | "skipPreview"
> = {
  Intro: "skipIntro",
  Outro: "skipOutro",
  Recap: "skipRecap",
  Commercial: "skipCommercial",
  Preview: "skipPreview",
};

interface UseSegmentSkipperProps {
  segments: MediaTimeSegment[];
  segmentType: SegmentType;
  currentTime: number;
  totalDuration?: number;
  seek: (time: number) => void;
  /** Per-series/season override from the in-player Skip Intro/Outro panel. */
  skipModeOverride?: SegmentSkipMode;
}

interface UseSegmentSkipperReturn {
  currentSegment: MediaTimeSegment | null;
  skipSegment: (useHaptics?: boolean) => void;
  skipMode: SegmentSkipMode;
}

/**
 * Generic hook for a single media segment type (intro, outro, recap, commercial, preview).
 * Reports the segment currently under the playhead, its skip mode, and a skip action.
 * Auto-skip is NOT performed here: the consumer drives it from the priority-resolved
 * active segment so overlapping segments can't trigger competing seeks.
 */
export const useSegmentSkipper = ({
  segments,
  segmentType,
  currentTime,
  totalDuration,
  seek,
  skipModeOverride,
}: UseSegmentSkipperProps): UseSegmentSkipperReturn => {
  const { settings } = useSettings();
  const haptic = useHaptic();

  // Mirror the declared default rather than "none": settings is only missing
  // while it loads, and hiding the button there would contradict defaultValues.
  const skipMode: SegmentSkipMode =
    skipModeOverride ?? settings?.[SEGMENT_TO_SETTING[segmentType]] ?? "ask";

  // The segment the user just skipped. Kept for the whole item: a seek can
  // snap to a keyframe short of endTime (so the reported position stays inside
  // the segment) and a transcode can bounce the position back into it after
  // leaving. The button goes away on the tap, not when the playhead catches up.
  const [dismissedSegment, setDismissedSegment] =
    useState<MediaTimeSegment | null>(null);

  // A new segment list means a new item (or changed markers): forget the
  // dismissal, or an identical intro range on the next episode stays hidden.
  useEffect(() => {
    setDismissedSegment(null);
  }, [segments]);

  const currentSegment = useMemo(() => {
    const match =
      segments.find(
        (s) => currentTime >= s.startTime && currentTime < s.endTime,
      ) ?? null;
    if (
      match &&
      dismissedSegment &&
      match.startTime === dismissedSegment.startTime &&
      match.endTime === dismissedSegment.endTime
    ) {
      return null;
    }
    return match;
  }, [segments, currentTime, dismissedSegment]);

  // Refs keep skipSegment's identity stable across seek/haptic changes
  // (haptic is unstable when disabled), so the consumer's auto-skip effect
  // doesn't re-fire spuriously.
  const seekRef = useRef(seek);
  const hapticRef = useRef(haptic);
  useEffect(() => {
    seekRef.current = seek;
    hapticRef.current = haptic;
  });

  const skipSegment = useCallback(
    (useHaptics = true) => {
      if (!currentSegment || skipMode === "none") return;

      // Dismiss before seeking: the player may land on a keyframe still inside
      // the segment, and the button must not stay up for that.
      setDismissedSegment(currentSegment);

      // Outro endTime sometimes exceeds the actual file duration. Keep a 2s
      // buffer so the player's natural end-of-video flow (next-episode
      // countdown, etc.) still fires instead of stalling at the exact end.
      let target = currentSegment.endTime;
      if (
        segmentType === "Outro" &&
        totalDuration != null &&
        Number.isFinite(totalDuration) &&
        target >= totalDuration
      ) {
        target = Math.max(0, totalDuration - 2);
        // Deep inside such an outro the clamped target sits behind the
        // playhead, and seeking there would rewind. Nothing left to skip, so
        // let playback run into the end-of-video flow on its own.
        if (target <= currentTime) return;
      }

      seekRef.current(target);

      if (useHaptics) hapticRef.current();
    },
    [currentSegment, segmentType, totalDuration, skipMode, currentTime],
  );

  return {
    currentSegment: skipMode === "none" ? null : currentSegment,
    skipSegment,
    skipMode,
  };
};
