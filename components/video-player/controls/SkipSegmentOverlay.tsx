import type { FC } from "react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useControlsSafeAreaInsets } from "@/hooks/useControlsSafeAreaInsets";
import { resolveHorizontalEdgeInset, SKIP_OVERLAY_OFFSET } from "./constants";
import NextEpisodeCountDownButton from "./NextEpisodeCountDownButton";
import SkipButton from "./SkipButton";

interface Props {
  showSkipButton: boolean;
  /**
   * Label for the generic skip button. It carries whichever segment type is
   * active (Intro, Recap, Commercial, Preview), so it cannot be hardcoded.
   */
  skipButtonText?: string;
  showSkipCreditButton: boolean;
  skipCreditButtonText?: string;
  hasContentAfterCredits: boolean;
  willShowNextEpisode: boolean;
  showNextEpisode: boolean;
  autoAdvanceNextEpisode: boolean;
  /** Media time left in the current item, in milliseconds. */
  remainingTime: number;
  isPlaying: boolean;
  /** Id of the item being played, to scope the countdown to it. */
  itemId?: string | null;
  nextIsEpisode?: boolean;
  nextTitle?: string;
  nextSubtitle?: string;
  nextImageUrl?: string;
  skipIntro: () => void;
  skipCredit: () => void;
  onNextEpisodeFinish: () => void;
  onNextEpisodePress: () => void;
  onNextEpisodeCancel?: () => void;
  controlsVisible: boolean;
  hasChapters?: boolean;
}

const ANIM_DURATION = 240;

// Keeps `value` true for `duration` ms after it turns false. SkipButton hides
// itself instantly via a `hidden` (display:none) class, which would preempt
// the parent's opacity fade-out — lagging the flag keeps the button rendered
// (and visible) while the fade plays out.
const useDelayedHide = (value: boolean, duration: number): boolean => {
  const [display, setDisplay] = useState(value);
  useEffect(() => {
    if (value) {
      setDisplay(true);
      return;
    }
    const t = setTimeout(() => setDisplay(false), duration);
    return () => clearTimeout(t);
  }, [value, duration]);
  return value || display;
};

/**
 * Floating Skip Intro / Skip Credits buttons shown independently of the
 * player controls. They sit on the left edge while the next-episode countdown
 * keeps the right corner. Smoothly dodges above the bottom bar when controls
 * appear, matching Hills' spring offset transition.
 */
export const SkipSegmentOverlay: FC<Props> = ({
  showSkipButton,
  skipButtonText,
  showSkipCreditButton,
  skipCreditButtonText,
  hasContentAfterCredits,
  willShowNextEpisode,
  showNextEpisode,
  autoAdvanceNextEpisode,
  remainingTime,
  isPlaying,
  itemId,
  nextIsEpisode,
  nextTitle,
  nextSubtitle,
  nextImageUrl,
  skipIntro,
  skipCredit,
  onNextEpisodeFinish,
  onNextEpisodePress,
  onNextEpisodeCancel,
  controlsVisible,
  hasChapters: _hasChapters,
}) => {
  const insets = useControlsSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const { t } = useTranslation();

  const showCredit =
    showSkipCreditButton && (hasContentAfterCredits || !willShowNextEpisode);
  const visible = showSkipButton || showCredit || showNextEpisode;

  const renderSkip = useDelayedHide(showSkipButton, ANIM_DURATION);
  const renderCredit = useDelayedHide(showCredit, ANIM_DURATION);

  // The skip action clears the active segment, so the control falls back to
  // the Intro label on the very render the pill starts fading out. Hold the
  // last label so a recap/commercial/preview pill does not change text mid-fade.
  const skipLabel = skipButtonText ?? t("player.skip_intro");
  const lastSkipLabel = useRef(skipLabel);
  useEffect(() => {
    if (showSkipButton) lastSkipLabel.current = skipLabel;
  }, [showSkipButton, skipLabel]);

  const visibleOffset = isLandscape
    ? SKIP_OVERLAY_OFFSET.VISIBLE_LANDSCAPE
    : SKIP_OVERLAY_OFFSET.VISIBLE_PORTRAIT;
  const targetTranslateY = controlsVisible
    ? -(visibleOffset - SKIP_OVERLAY_OFFSET.HIDDEN)
    : 0;

  const opacity = useSharedValue(visible ? 1 : 0);
  const translateY = useSharedValue(targetTranslateY);

  useEffect(() => {
    opacity.value = withTiming(visible ? 1 : 0, {
      duration: ANIM_DURATION,
      easing: Easing.out(Easing.quad),
    });
  }, [visible, opacity]);

  useEffect(() => {
    translateY.value = withTiming(targetTranslateY, {
      duration: ANIM_DURATION,
      easing: Easing.out(Easing.cubic),
    });
  }, [targetTranslateY, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const bottom = insets.bottom + SKIP_OVERLAY_OFFSET.HIDDEN;
  const left = resolveHorizontalEdgeInset(insets.left);
  const right = resolveHorizontalEdgeInset(insets.right);

  return (
    <Animated.View
      testID='skip-segment-overlay'
      style={[styles.container, { left, right, bottom }, animatedStyle]}
      pointerEvents={visible ? "box-none" : "none"}
    >
      <View
        testID='skip-segment-buttons'
        pointerEvents='box-none'
        style={styles.skipGroup}
      >
        <SkipButton
          showButton={renderSkip}
          onPress={skipIntro}
          buttonText={showSkipButton ? skipLabel : lastSkipLabel.current}
        />
        <SkipButton
          showButton={renderCredit}
          onPress={skipCredit}
          buttonText={skipCreditButtonText ?? t("player.skip_credits")}
        />
      </View>
      <NextEpisodeCountDownButton
        show={showNextEpisode}
        autoAdvance={autoAdvanceNextEpisode}
        remainingMs={remainingTime}
        isPlaying={isPlaying}
        itemId={itemId}
        nextIsEpisode={nextIsEpisode}
        nextTitle={nextTitle}
        nextSubtitle={nextSubtitle}
        nextImageUrl={nextImageUrl}
        onFinish={onNextEpisodeFinish}
        onPress={onNextEpisodePress}
        onCancel={onNextEpisodeCancel}
      />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 8,
    zIndex: 15,
  },
  skipGroup: {
    flexDirection: "row",
    gap: 8,
    flexShrink: 0,
  },
});
