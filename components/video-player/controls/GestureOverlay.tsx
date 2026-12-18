import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, useWindowDimensions, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { Text } from "@/components/common/Text";
import { useControlsSafeAreaInsets } from "@/hooks/useControlsSafeAreaInsets";
import { useHaptic } from "@/hooks/useHaptic";
import { useSettings } from "@/utils/atoms/settings";
import {
  calculateHorizontalSwipeSeek,
  formatPlayerClockSeconds,
  formatSignedSeekDeltaSeconds,
} from "@/utils/playerGestureSeek";
import { CONTROLS_CONSTANTS, PLAYER_THEME } from "./constants";
import { useGestureDetection } from "./hooks/useGestureDetection";
import { useVolumeAndBrightness } from "./hooks/useVolumeAndBrightness";

interface Props {
  showControls: boolean;
  onToggleControls: () => void;
  onTogglePlay?: () => void;
  progress?: SharedValue<number>;
  durationMs?: number;
  onHorizontalScrubStart?: () => void;
  onHorizontalScrubMove?: (targetMs: number) => void;
  onHorizontalScrubEnd?: (targetMs: number) => void;
  onHorizontalScrubCancel?: () => void;
  onHoldSpeedStart?: () => void;
  onHoldSpeedEnd?: () => void;
  isPlaying?: boolean;
  videoTopOffset?: number;
}

interface FeedbackState {
  visible: boolean;
  icon: string;
  text: string;
  secondaryText?: string;
  deltaText?: string;
  /** 0..100 when rendering a Hills-style progress-bar HUD (volume/brightness/scrub). */
  meterPercent?: number;
  variant?: "top" | "scrub" | "icon";
}

const volumeIconForPercent = (percent: number) => {
  if (percent <= 0) return "volume-mute";
  if (percent < 40) return "volume-low";
  return "volume-high";
};

export const GestureOverlay = ({
  showControls,
  onToggleControls,
  onTogglePlay,
  progress,
  durationMs = 0,
  onHorizontalScrubStart,
  onHorizontalScrubMove,
  onHorizontalScrubEnd,
  onHorizontalScrubCancel,
  onHoldSpeedStart,
  onHoldSpeedEnd,
  isPlaying = true,
  videoTopOffset = 0,
}: Props) => {
  const { settings } = useSettings();
  const insets = useControlsSafeAreaInsets();
  const lightHaptic = useHaptic("light");
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();

  const [feedback, setFeedback] = useState<FeedbackState>({
    visible: false,
    icon: "",
    text: "",
  });
  const [fadeAnim] = useState(new Animated.Value(0));
  const [scrimOpacity] = useState(
    new Animated.Value(CONTROLS_CONSTANTS.CONTROLS_SCRIM_OPACITY),
  );
  const isDraggingRef = useRef(false);
  const isHoldSpeedActiveRef = useRef(false);
  const isHorizontalScrubActiveRef = useRef(false);
  const horizontalScrubStartSecRef = useRef(0);
  const horizontalScrubTargetSecRef = useRef(0);
  const hideScheduledRef = useRef(false);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastUpdateTime = useRef(0);
  const lastScrubHudTime = useRef(0);

  useEffect(() => {
    return () => {
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    };
  }, []);

  const showFeedback = useCallback(
    (
      icon: string,
      text: string,
      options?: {
        secondaryText?: string;
        deltaText?: string;
        isDuringDrag?: boolean;
        variant?: "top" | "scrub" | "icon";
        meterPercent?: number;
      },
    ) => {
      const {
        secondaryText,
        deltaText,
        isDuringDrag = false,
        variant = "top",
        meterPercent,
      } = options ?? {};

      requestAnimationFrame(() => {
        setFeedback({
          visible: true,
          icon,
          text,
          secondaryText,
          deltaText,
          variant,
          meterPercent,
        });

        if (!isDuringDrag) {
          if (hideTimeoutRef.current) {
            clearTimeout(hideTimeoutRef.current);
            hideTimeoutRef.current = null;
          }
          hideScheduledRef.current = false;
          fadeAnim.stopAnimation();
          Animated.sequence([
            Animated.timing(fadeAnim, {
              toValue: 1,
              duration: 130,
              useNativeDriver: true,
            }),
            Animated.delay(550),
            Animated.timing(fadeAnim, {
              toValue: 0,
              duration: 220,
              useNativeDriver: true,
            }),
          ]).start(({ finished }) => {
            if (!finished) return;
            requestAnimationFrame(() => {
              setFeedback((prev) => ({ ...prev, visible: false }));
            });
          });
        } else if (!isDraggingRef.current && !hideScheduledRef.current) {
          if (hideTimeoutRef.current) {
            clearTimeout(hideTimeoutRef.current);
            hideTimeoutRef.current = null;
          }
          hideScheduledRef.current = false;
          isDraggingRef.current = true;
          fadeAnim.stopAnimation();
          fadeAnim.setValue(1);
        }
      });
    },
    [fadeAnim],
  );

  const hideDragFeedback = useCallback(() => {
    isDraggingRef.current = false;
    hideScheduledRef.current = true;
    if (hideTimeoutRef.current) {
      clearTimeout(hideTimeoutRef.current);
    }
    hideTimeoutRef.current = setTimeout(() => {
      fadeAnim.stopAnimation();
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 240,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        requestAnimationFrame(() => {
          setFeedback((prev) => ({ ...prev, visible: false }));
          hideScheduledRef.current = false;
        });
      });
    }, 120);
  }, [fadeAnim]);

  const {
    startVolumeDrag,
    updateVolumeDrag,
    endVolumeDrag,
    startBrightnessDrag,
    updateBrightnessDrag,
    endBrightnessDrag,
  } = useVolumeAndBrightness({
    onVolumeChange: (volume: number) => {
      const now = Date.now();
      if (now - lastUpdateTime.current < 40) return;
      lastUpdateTime.current = now;

      requestAnimationFrame(() => {
        showFeedback(volumeIconForPercent(volume), `${volume}%`, {
          isDuringDrag: true,
          variant: "top",
          meterPercent: volume,
        });
      });
    },
    onBrightnessChange: (brightness: number) => {
      const now = Date.now();
      if (now - lastUpdateTime.current < 40) return;
      lastUpdateTime.current = now;

      requestAnimationFrame(() => {
        showFeedback("sunny", `${brightness}%`, {
          isDuringDrag: true,
          variant: "top",
          meterPercent: brightness,
        });
      });
    },
  });

  const handleHorizontalDragStart = useCallback(() => {
    if (!Number.isFinite(durationMs) || durationMs <= 0) return;
    const startSec = Math.max(0, (progress?.value ?? 0) / 1000);
    isHorizontalScrubActiveRef.current = true;
    horizontalScrubStartSecRef.current = startSec;
    horizontalScrubTargetSecRef.current = startSec;
    lastScrubHudTime.current = 0;
    onHorizontalScrubStart?.();
  }, [durationMs, progress, onHorizontalScrubStart]);

  const handleHorizontalDragMove = useCallback(
    (deltaX: number) => {
      if (
        !isHorizontalScrubActiveRef.current ||
        !Number.isFinite(durationMs) ||
        durationMs <= 0
      ) {
        return;
      }
      const durationSec = durationMs / 1000;
      const { targetSec, deltaSec, progressPercent } =
        calculateHorizontalSwipeSeek({
          startPositionSec: horizontalScrubStartSecRef.current,
          deltaX,
          containerWidth: windowWidth,
          durationSec,
        });
      horizontalScrubTargetSecRef.current = targetSec;
      onHorizontalScrubMove?.(targetSec * 1000);

      const now = Date.now();
      if (now - lastScrubHudTime.current < 32) return;
      lastScrubHudTime.current = now;

      showFeedback(
        deltaSec < 0 ? "play-back" : "play-forward",
        formatPlayerClockSeconds(targetSec),
        {
          secondaryText: `/ ${formatPlayerClockSeconds(durationSec)}`,
          deltaText: formatSignedSeekDeltaSeconds(deltaSec),
          meterPercent: progressPercent,
          isDuringDrag: true,
          variant: "scrub",
        },
      );
    },
    [durationMs, windowWidth, onHorizontalScrubMove, showFeedback],
  );

  const handleHorizontalDragEnd = useCallback(
    (deltaX: number) => {
      if (!isHorizontalScrubActiveRef.current) return;
      isHorizontalScrubActiveRef.current = false;
      const durationSec = durationMs / 1000;
      const finalTargetSec =
        Number.isFinite(durationSec) && durationSec > 0
          ? calculateHorizontalSwipeSeek({
              startPositionSec: horizontalScrubStartSecRef.current,
              deltaX,
              containerWidth: windowWidth,
              durationSec,
            }).targetSec
          : horizontalScrubTargetSecRef.current;
      onHorizontalScrubEnd?.(finalTargetSec * 1000);
      hideDragFeedback();
    },
    [durationMs, windowWidth, onHorizontalScrubEnd, hideDragFeedback],
  );

  const handleHorizontalDragCancel = useCallback(() => {
    if (!isHorizontalScrubActiveRef.current) return;
    isHorizontalScrubActiveRef.current = false;
    onHorizontalScrubCancel?.();
    hideDragFeedback();
  }, [onHorizontalScrubCancel, hideDragFeedback]);

  const handleDoubleTap = useCallback(() => {
    if (!onTogglePlay) return;
    const nextWillPlay = !isPlaying;
    onTogglePlay();
    showFeedback(nextWillPlay ? "play" : "pause", "", { variant: "icon" });
  }, [onTogglePlay, isPlaying, showFeedback]);

  const handleHoldSpeedStart = useCallback(() => {
    if (!settings.enableHoldToSpeed) return;
    if (!isPlaying) return;
    if (isHoldSpeedActiveRef.current) return;
    isHoldSpeedActiveRef.current = true;
    lightHaptic();
    requestAnimationFrame(() => {
      onHoldSpeedStart?.();
      Animated.timing(scrimOpacity, {
        toValue: CONTROLS_CONSTANTS.HOLD_SPEED_DIM_OPACITY,
        duration: CONTROLS_CONSTANTS.HOLD_SPEED_DIM_DURATION,
        useNativeDriver: true,
      }).start();
      showFeedback("play-forward", `${settings.holdToSpeedRate}×`, {
        isDuringDrag: true,
        variant: "top",
      });
    });
  }, [
    settings.enableHoldToSpeed,
    settings.holdToSpeedRate,
    isPlaying,
    lightHaptic,
    onHoldSpeedStart,
    showFeedback,
    scrimOpacity,
  ]);

  const handleHoldSpeedEnd = useCallback(() => {
    if (!isHoldSpeedActiveRef.current) return;
    isHoldSpeedActiveRef.current = false;
    requestAnimationFrame(() => {
      onHoldSpeedEnd?.();
      Animated.timing(scrimOpacity, {
        toValue: CONTROLS_CONSTANTS.CONTROLS_SCRIM_OPACITY,
        duration: CONTROLS_CONSTANTS.HOLD_SPEED_DIM_DURATION,
        useNativeDriver: true,
      }).start();
      hideDragFeedback();
    });
  }, [onHoldSpeedEnd, hideDragFeedback, scrimOpacity]);

  // A hold must not survive the overlay being removed, since entering
  // picture in picture unmounts the controls mid-gesture
  useEffect(() => {
    return () => {
      handleHoldSpeedEnd();
      handleHorizontalDragCancel();
    };
  }, [handleHoldSpeedEnd, handleHorizontalDragCancel]);

  const handleVerticalDragStart = useCallback(
    (side: "left" | "right", startY: number) => {
      if (side === "left" && settings.enableLeftSideBrightnessSwipe) {
        lightHaptic();
        requestAnimationFrame(() => {
          startBrightnessDrag(startY);
        });
      } else if (side === "right" && settings.enableRightSideVolumeSwipe) {
        lightHaptic();
        requestAnimationFrame(() => {
          startVolumeDrag(startY);
        });
      }
    },
    [
      settings.enableLeftSideBrightnessSwipe,
      settings.enableRightSideVolumeSwipe,
      lightHaptic,
      startBrightnessDrag,
      startVolumeDrag,
    ],
  );

  const handleVerticalDragMove = useCallback(
    (side: "left" | "right", deltaY: number) => {
      requestAnimationFrame(() => {
        if (side === "left" && settings.enableLeftSideBrightnessSwipe) {
          updateBrightnessDrag(deltaY);
        } else if (side === "right" && settings.enableRightSideVolumeSwipe) {
          updateVolumeDrag(deltaY);
        }
      });
    },
    [
      settings.enableLeftSideBrightnessSwipe,
      settings.enableRightSideVolumeSwipe,
      updateBrightnessDrag,
      updateVolumeDrag,
    ],
  );

  const handleVerticalDragEnd = useCallback(
    (side: "left" | "right") => {
      requestAnimationFrame(() => {
        if (side === "left") {
          endBrightnessDrag();
        } else {
          endVolumeDrag();
        }
        hideDragFeedback();
      });
    },
    [endBrightnessDrag, endVolumeDrag, hideDragFeedback],
  );

  const holdSpeedEnabled = settings.enableHoldToSpeed;

  const {
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handleTouchCancel,
  } = useGestureDetection({
    onHorizontalDragStart: handleHorizontalDragStart,
    onHorizontalDragMove: handleHorizontalDragMove,
    onHorizontalDragEnd: handleHorizontalDragEnd,
    onHorizontalDragCancel: handleHorizontalDragCancel,
    onVerticalDragStart: handleVerticalDragStart,
    onVerticalDragMove: handleVerticalDragMove,
    onVerticalDragEnd: handleVerticalDragEnd,
    onTap: onToggleControls,
    onDoubleTap: onTogglePlay ? handleDoubleTap : undefined,
    onLongPressStart: holdSpeedEnabled ? handleHoldSpeedStart : undefined,
    onLongPressEnd: holdSpeedEnabled ? handleHoldSpeedEnd : undefined,
    longPressDuration: CONTROLS_CONSTANTS.HOLD_SPEED_DELAY,
    windowWidth,
    windowHeight,
  });

  const isTopFeedback = feedback.variant === "top";
  const isScrubFeedback = feedback.variant === "scrub";
  const isIconFeedback = feedback.variant === "icon";
  const topAnchor = Math.max(insets.top + 14, videoTopOffset + 10);

  return (
    <>
      {/* Visual scrim when controls or hold-speed dim are active */}
      {showControls ? (
        <Animated.View
          pointerEvents='none'
          style={{
            position: "absolute",
            width: windowWidth,
            height: windowHeight,
            backgroundColor: "black",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            opacity: scrimOpacity,
          }}
        />
      ) : null}

      {/* Unified gesture detection plane (works with controls shown or hidden) */}
      <View
        testID='gesture-overlay-surface'
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        style={{
          position: "absolute",
          width: windowWidth,
          height: windowHeight,
          backgroundColor: "transparent",
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
        }}
      />

      {/* Hills-style glass HUD overlay (top pill for volume/brightness/2x, center card for horizontal scrub, icon badge for double-tap play/pause) */}
      {feedback.visible && (
        <View
          pointerEvents='none'
          style={[
            styles.hudLayer,
            isTopFeedback
              ? { top: topAnchor, justifyContent: "center" }
              : styles.hudCenterBand,
          ]}
        >
          {isIconFeedback ? (
            <Animated.View
              testID='gesture-play-pause-hud'
              style={[styles.iconBadge, { opacity: fadeAnim }]}
            >
              <Ionicons
                name={feedback.icon as any}
                size={26}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Animated.View>
          ) : isScrubFeedback ? (
            <Animated.View
              testID='gesture-scrub-hud'
              style={[styles.scrubCard, { opacity: fadeAnim }]}
            >
              <View style={styles.scrubRow}>
                <Ionicons
                  name={feedback.icon as any}
                  size={16}
                  color={PLAYER_THEME.TEXT_PRIMARY}
                />
                <Text style={styles.scrubPrimaryTime}>{feedback.text}</Text>
                {feedback.secondaryText ? (
                  <Text style={styles.scrubSecondaryTime}>
                    {feedback.secondaryText}
                  </Text>
                ) : null}
                {feedback.deltaText ? (
                  <Text style={styles.scrubDelta}>{feedback.deltaText}</Text>
                ) : null}
              </View>
              {typeof feedback.meterPercent === "number" && (
                <View style={styles.scrubMeterTrack}>
                  <View
                    style={[
                      styles.meterFill,
                      {
                        width: `${Math.max(0, Math.min(100, feedback.meterPercent))}%`,
                      },
                    ]}
                  />
                </View>
              )}
            </Animated.View>
          ) : (
            <Animated.View
              style={[
                styles.hudPill,
                isTopFeedback && styles.hudTopPill,
                { opacity: fadeAnim },
              ]}
            >
              <Ionicons
                name={feedback.icon as any}
                size={16}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
              {typeof feedback.meterPercent === "number" && (
                <View style={styles.meterTrack}>
                  <View
                    style={[
                      styles.meterFill,
                      {
                        width: `${Math.max(0, Math.min(100, feedback.meterPercent))}%`,
                      },
                    ]}
                  />
                </View>
              )}
              <Text style={styles.hudTopText}>{feedback.text}</Text>
            </Animated.View>
          )}
        </View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  hudLayer: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    zIndex: 20,
  },
  hudCenterBand: {
    top: 0,
    bottom: 0,
    justifyContent: "center",
  },
  hudPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderColor: PLAYER_THEME.BORDER,
    borderWidth: 0.5,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  hudTopPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 10,
  },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PLAYER_THEME.SURFACE,
    borderColor: PLAYER_THEME.BORDER,
    borderWidth: 0.5,
  },
  scrubCard: {
    alignItems: "center",
    gap: 8,
    backgroundColor: PLAYER_THEME.SURFACE_STRONG,
    borderColor: PLAYER_THEME.BORDER,
    borderWidth: 0.5,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 16,
    minWidth: 196,
  },
  scrubRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  scrubPrimaryTime: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 16,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  scrubSecondaryTime: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 13,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  scrubDelta: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    marginLeft: 4,
  },
  scrubMeterTrack: {
    width: 164,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: PLAYER_THEME.TRACK_BG,
    overflow: "hidden",
  },
  meterTrack: {
    width: 96,
    height: 4,
    borderRadius: 2,
    backgroundColor: PLAYER_THEME.TRACK_BG,
    overflow: "hidden",
  },
  meterFill: {
    height: "100%",
    borderRadius: 2,
    backgroundColor: PLAYER_THEME.TEXT_PRIMARY,
  },
  hudTopText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    minWidth: 34,
    textAlign: "right",
  },
});
