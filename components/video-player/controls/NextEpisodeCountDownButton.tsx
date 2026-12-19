import { Ionicons } from "@expo/vector-icons";
import type React from "react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  StyleSheet,
  TouchableOpacity,
  View,
  type ViewProps,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { Image } from "@/components/common/ServerImage";
import { Text } from "@/components/common/Text";
import { NEXT_EPISODE_COUNTDOWN_MS } from "@/constants/Playback";
import { PLAYER_THEME } from "./constants";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RING_SIZE = 44;
const RING_STROKE_WIDTH = 3;
const RING_RADIUS = (RING_SIZE - RING_STROKE_WIDTH) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface NextEpisodeCountDownButtonProps extends ViewProps {
  onFinish?: () => void;
  onPress?: () => void;
  onCancel?: () => void;
  show: boolean;
  // When false, the button is shown as a plain tap target with no fill
  // animation and never auto-advances — used when the trigger that revealed
  // it (e.g. credits-segment metadata) isn't reliable enough to act on
  // without the user confirming.
  autoAdvance?: boolean;
  /** Media time left in the current item, in milliseconds. */
  remainingMs: number;
  isPlaying: boolean;
  /** Id of the item being played, to scope the countdown to it. */
  itemId?: string | null;
  /** False when a play queue lines up something else, a movie for instance. */
  nextIsEpisode?: boolean;
  nextTitle?: string;
  nextSubtitle?: string;
  nextImageUrl?: string;
}

/** Media time the fill represents, matching the window the button appears in. */
const COUNTDOWN_WINDOW_MS = NEXT_EPISODE_COUNTDOWN_MS;
/**
 * The player reports its position about once a second, so the last sample of
 * an item can sit that far short of the end. Anything inside this window is
 * the end of the item.
 */
const END_OF_ITEM_MS = 1000;
/** One position sample: the interval a single fill step has to cover. */
const SAMPLE_MS = 1000;

const NextEpisodeCountDownButton: React.FC<NextEpisodeCountDownButtonProps> = ({
  onFinish,
  onPress,
  onCancel,
  show,
  autoAdvance = true,
  remainingMs,
  isPlaying,
  itemId,
  nextIsEpisode = true,
  nextTitle,
  nextSubtitle,
  nextImageUrl,
  style,
  ...props
}) => {
  const targetFraction =
    show && autoAdvance
      ? Math.min(Math.max(remainingMs / COUNTDOWN_WINDOW_MS, 0), 1)
      : 0;
  const ringFraction = useSharedValue(targetFraction);
  const wasShownRef = useRef(false);
  // Advancing is one-way per appearance: without this, any re-render inside
  // the end-of-item window would navigate again.
  const hasAdvancedRef = useRef(false);
  // The remaining time is only trustworthy once the player has reported a
  // position for the item on screen. Until then it still describes the
  // previous episode, which reads as "one second left" the moment the next one
  // starts and would chain through a whole season. Advancing waits for a
  // sample that is clearly not the end.
  const hasSeenItemRunningRef = useRef(false);
  const countedItemRef = useRef(itemId);

  useEffect(() => {
    if (!show) {
      wasShownRef.current = false;
      cancelAnimation(ringFraction);
      ringFraction.value = 0;
      hasAdvancedRef.current = false;
      return;
    }

    if (!autoAdvance) {
      wasShownRef.current = true;
      cancelAnimation(ringFraction);
      ringFraction.value = 0;
      return;
    }

    if (!wasShownRef.current) {
      wasShownRef.current = true;
      cancelAnimation(ringFraction);
      ringFraction.value = targetFraction;
      return;
    }

    // Pausing freezes the fill where it stands. Without cancelling, the tween
    // already in flight would keep creeping for up to a sample after playback
    // stopped.
    if (!isPlaying) {
      cancelAnimation(ringFraction);
      return;
    }

    // Reach for the next sample instead of jumping to it, so the ring sweeps
    // continuously between two position reports (matching native countdown).
    ringFraction.value = withTiming(targetFraction, {
      duration: SAMPLE_MS,
      easing: Easing.linear,
    });

    // Cancel on unmount so nothing keeps animating after the player is gone.
    return () => {
      cancelAnimation(ringFraction);
    };
  }, [show, autoAdvance, targetFraction, ringFraction, isPlaying]);

  useEffect(() => {
    if (countedItemRef.current !== itemId) {
      countedItemRef.current = itemId;
      // An in-place episode switch keeps this mounted with `show` still true,
      // so without emptying the fill the new item would inherit the old one's
      // while its first media-clock sample is still the outgoing episode's.
      wasShownRef.current = false;
      cancelAnimation(ringFraction);
      ringFraction.value = 0;
      hasSeenItemRunningRef.current = false;
      hasAdvancedRef.current = false;
    }
    if (remainingMs > END_OF_ITEM_MS) hasSeenItemRunningRef.current = true;

    if (!show || !autoAdvance || !onFinish) return;
    if (hasAdvancedRef.current || !hasSeenItemRunningRef.current) return;
    // Android keeps the player open at the end of a file, so it pauses itself
    // there instead of reporting a position past the end. Treat a pause inside
    // the last sample as the end of the item, and keep the plain check for
    // players that do report past the item's duration.
    const reachedEnd = remainingMs <= 0;
    const stoppedAtEnd = !isPlaying && remainingMs <= END_OF_ITEM_MS;
    if (!reachedEnd && !stoppedAtEnd) return;
    hasAdvancedRef.current = true;
    onFinish();
  }, [
    show,
    autoAdvance,
    remainingMs,
    isPlaying,
    itemId,
    onFinish,
    ringFraction,
  ]);

  const animatedRingProps = useAnimatedProps(() => ({
    strokeDashoffset:
      RING_CIRCUMFERENCE * (1 - Math.min(Math.max(ringFraction.value, 0), 1)),
  }));

  const { t } = useTranslation();

  if (!show) {
    return null;
  }

  const fallbackLabel = t(
    nextIsEpisode ? "player.next_episode" : "player.up_next",
  );
  const displayTitle = nextTitle?.trim() || fallbackLabel;
  const displaySubtitle = nextSubtitle?.trim();
  const trimmedImageUrl = nextImageUrl?.trim();

  return (
    <View
      testID='next-episode-countdown-card'
      style={[styles.card, style]}
      {...props}
    >
      {trimmedImageUrl ? (
        <View testID='next-episode-thumbnail' style={styles.thumbnailContainer}>
          <Image
            source={{ uri: trimmedImageUrl }}
            contentFit='cover'
            style={styles.thumbnailImage}
          />
        </View>
      ) : null}

      <View style={styles.textColumn}>
        {displaySubtitle ? (
          <Text
            numberOfLines={1}
            ellipsizeMode='tail'
            style={styles.subtitleText}
          >
            {displaySubtitle}
          </Text>
        ) : null}
        <Text numberOfLines={2} ellipsizeMode='tail' style={styles.titleText}>
          {displayTitle}
        </Text>
      </View>

      <TouchableOpacity
        testID='next-episode-play-button'
        accessibilityRole='button'
        accessibilityLabel={fallbackLabel}
        activeOpacity={0.75}
        onPress={onPress}
        style={styles.playButton}
      >
        <Svg width={RING_SIZE} height={RING_SIZE} style={styles.ringSvg}>
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            stroke='rgba(255, 255, 255, 0.3)'
            strokeWidth={RING_STROKE_WIDTH}
            fill='none'
          />
          <AnimatedCircle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            stroke='#FFFFFF'
            strokeWidth={RING_STROKE_WIDTH}
            strokeLinecap='round'
            strokeDasharray={RING_CIRCUMFERENCE}
            animatedProps={animatedRingProps}
            fill='none'
          />
        </Svg>
        <Ionicons
          name='play'
          size={20}
          color='#FFFFFF'
          style={styles.playIcon}
        />
      </TouchableOpacity>

      <TouchableOpacity
        testID='next-episode-cancel-button'
        accessibilityRole='button'
        accessibilityLabel={t("common.cancel")}
        activeOpacity={0.75}
        onPress={onCancel}
        style={styles.cancelButton}
      >
        <Ionicons name='close' size={18} color='rgba(255, 255, 255, 0.8)' />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
    flexShrink: 1,
    maxWidth: "100%",
  },
  thumbnailContainer: {
    width: 92,
    height: 52,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    flexShrink: 0,
  },
  thumbnailImage: {
    width: "100%",
    height: "100%",
  },
  textColumn: {
    flexShrink: 1,
    maxWidth: 160,
    gap: 2,
  },
  subtitleText: {
    fontSize: 11,
    lineHeight: 14,
    color: "rgba(255, 255, 255, 0.7)",
  },
  titleText: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  playButton: {
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  ringSvg: {
    position: "absolute",
    top: 0,
    left: 0,
    transform: [{ rotate: "-90deg" }],
  },
  playIcon: {
    marginLeft: 2,
  },
  cancelButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});

export default NextEpisodeCountDownButton;
