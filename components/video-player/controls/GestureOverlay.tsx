import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "@/components/common/Text";
import { useControlsSafeAreaInsets } from "@/hooks/useControlsSafeAreaInsets";
import { useHaptic } from "@/hooks/useHaptic";
import { useSettings } from "@/utils/atoms/settings";
import { CONTROLS_CONSTANTS, PLAYER_THEME } from "./constants";
import { useGestureDetection } from "./hooks/useGestureDetection";
import { useVolumeAndBrightness } from "./hooks/useVolumeAndBrightness";

interface Props {
  showControls: boolean;
  onToggleControls: () => void;
  onSkipForward: () => void;
  onSkipBackward: () => void;
  onHoldSpeedStart?: () => void;
  onHoldSpeedEnd?: () => void;
  isPlaying?: boolean;
  videoTopOffset?: number;
}

interface FeedbackState {
  visible: boolean;
  icon: string;
  text: string;
  /** 0..100 when rendering a Hills-style top progress-bar HUD (volume/brightness). */
  meterPercent?: number;
  side?: "left" | "right";
  placement?: "center" | "top";
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const volumeIconForPercent = (percent: number) => {
  if (percent <= 0) return "volume-mute";
  if (percent < 40) return "volume-low";
  return "volume-high";
};

export const GestureOverlay = ({
  showControls,
  onToggleControls,
  onSkipForward,
  onSkipBackward,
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
  const hideScheduledRef = useRef(false);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastUpdateTime = useRef(0);
  const seekAccumRef = useRef<{ side: "left" | "right"; total: number }>({
    side: "right",
    total: 0,
  });
  const seekAccumResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
      if (seekAccumResetRef.current) clearTimeout(seekAccumResetRef.current);
    };
  }, []);

  const showFeedback = useCallback(
    (
      icon: string,
      text: string,
      options?: {
        side?: "left" | "right";
        isDuringDrag?: boolean;
        placement?: "center" | "top";
        meterPercent?: number;
      },
    ) => {
      const {
        side,
        isDuringDrag = false,
        placement = "center",
        meterPercent,
      } = options ?? {};

      requestAnimationFrame(() => {
        setFeedback({
          visible: true,
          icon,
          text,
          side,
          placement,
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
              duration: 150,
              useNativeDriver: true,
            }),
            Animated.delay(850),
            Animated.timing(fadeAnim, {
              toValue: 0,
              duration: 240,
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
          placement: "top",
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
          placement: "top",
          meterPercent: brightness,
        });
      });
    },
  });

  const triggerAccumulatedSeek = useCallback(
    (side: "left" | "right") => {
      const step =
        side === "right" ? settings.forwardSkipTime : settings.rewindSkipTime;
      const nextTotal =
        seekAccumRef.current.side === side
          ? seekAccumRef.current.total + step
          : step;
      seekAccumRef.current = { side, total: nextTotal };

      if (seekAccumResetRef.current) clearTimeout(seekAccumResetRef.current);
      seekAccumResetRef.current = setTimeout(() => {
        seekAccumRef.current = { side, total: 0 };
      }, CONTROLS_CONSTANTS.DOUBLE_TAP_CHAIN_RESET_MS);

      lightHaptic();
      requestAnimationFrame(() => {
        if (side === "right") {
          onSkipForward();
          showFeedback("play-forward", `+${nextTotal}s`, { side: "right" });
        } else {
          onSkipBackward();
          showFeedback("play-back", `-${nextTotal}s`, { side: "left" });
        }
      });
    },
    [
      settings.forwardSkipTime,
      settings.rewindSkipTime,
      lightHaptic,
      onSkipForward,
      onSkipBackward,
      showFeedback,
    ],
  );

  const handleSkipForward = useCallback(() => {
    if (!settings.enableHorizontalSwipeSkip) return;
    triggerAccumulatedSeek("right");
  }, [settings.enableHorizontalSwipeSkip, triggerAccumulatedSeek]);

  const handleSkipBackward = useCallback(() => {
    if (!settings.enableHorizontalSwipeSkip) return;
    triggerAccumulatedSeek("left");
  }, [settings.enableHorizontalSwipeSkip, triggerAccumulatedSeek]);

  const handleDoubleTap = useCallback(
    (side: "left" | "right") => {
      triggerAccumulatedSeek(side);
    },
    [triggerAccumulatedSeek],
  );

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
        placement: "top",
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
  useEffect(() => handleHoldSpeedEnd, [handleHoldSpeedEnd]);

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
    onSwipeLeft: handleSkipBackward,
    onSwipeRight: handleSkipForward,
    onVerticalDragStart: handleVerticalDragStart,
    onVerticalDragMove: handleVerticalDragMove,
    onVerticalDragEnd: handleVerticalDragEnd,
    onTap: onToggleControls,
    onDoubleTap: handleDoubleTap,
    onLongPressStart: holdSpeedEnabled ? handleHoldSpeedStart : undefined,
    onLongPressEnd: holdSpeedEnabled ? handleHoldSpeedEnd : undefined,
    longPressDuration: CONTROLS_CONSTANTS.HOLD_SPEED_DELAY,
    windowWidth,
    windowHeight,
  });

  const isTopFeedback = feedback.placement === "top";
  const topAnchor = Math.max(insets.top + 14, videoTopOffset + 10);

  return (
    <>
      {/* Gesture detection area */}
      {showControls ? (
        <AnimatedPressable
          onPress={onToggleControls}
          onLongPress={holdSpeedEnabled ? handleHoldSpeedStart : undefined}
          onPressOut={holdSpeedEnabled ? handleHoldSpeedEnd : undefined}
          delayLongPress={CONTROLS_CONSTANTS.HOLD_SPEED_DELAY}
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
      ) : (
        <Pressable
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
      )}

      {/* Hills-style glass HUD overlay (centered top bar for volume/brightness/2x, side pills for double-tap seek) */}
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
          <Animated.View
            style={[
              styles.hudPill,
              isTopFeedback && styles.hudTopPill,
              !isTopFeedback && feedback.side === "left" && styles.hudLeftSeek,
              !isTopFeedback &&
                feedback.side === "right" &&
                styles.hudRightSeek,
              { opacity: fadeAnim },
            ]}
          >
            <Ionicons
              name={feedback.icon as any}
              size={isTopFeedback ? 16 : 20}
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
            <Text style={isTopFeedback ? styles.hudTopText : styles.hudText}>
              {feedback.text}
            </Text>
          </Animated.View>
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
  hudLeftSeek: {
    position: "absolute",
    left: "16%",
  },
  hudRightSeek: {
    position: "absolute",
    right: "16%",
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
  hudText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});
