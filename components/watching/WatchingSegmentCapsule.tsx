import * as Haptics from "expo-haptics";
import { useState } from "react";
import {
  Animated,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { FLOATING_TAB_BAR_COLORS } from "@/constants/BottomNav";

export type WatchingSegmentKey = "continue" | "favorites";

export interface WatchingSegmentOption {
  key: WatchingSegmentKey;
  label: string;
}

export const WATCHING_CAPSULE_HEIGHT = 36;
export const WATCHING_CAPSULE_RADIUS = WATCHING_CAPSULE_HEIGHT / 2;
export const WATCHING_CAPSULE_TOP_GAP = 4;

const WATCHING_CAPSULE_PADDING = 3;
const WATCHING_CAPSULE_LEFT_INSET = 18;

type SegmentRect = {
  x: number;
  width: number;
};

interface Props {
  segments: WatchingSegmentOption[];
  activeKey: WatchingSegmentKey;
  onSelect: (key: WatchingSegmentKey) => void;
  scrollProgress?: Animated.Value;
  topInset: number;
  horizontalInset?: number;
}

/**
 * Compact, flat, left-aligned segmented pill control aligned with Hills.
 * Hugs its segment labels instead of stretching full width and slides its
 * active indicator smoothly with horizontal pager progress.
 */
export const WatchingSegmentCapsule: React.FC<Props> = ({
  segments,
  activeKey,
  onSelect,
  scrollProgress,
  topInset,
  horizontalInset = 0,
}) => {
  const [segmentRects, setSegmentRects] = useState<
    Partial<Record<number, SegmentRect>>
  >({});
  const horizontalPadding = Math.max(
    WATCHING_CAPSULE_LEFT_INSET,
    horizontalInset,
  );

  const handleSegmentLayout = (index: number, event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    if (width <= 0) return;
    setSegmentRects((previous) => {
      const existing = previous[index];
      if (existing && existing.x === x && existing.width === width) {
        return previous;
      }
      return { ...previous, [index]: { x, width } };
    });
  };

  const measuredRects = segments.map((_, index) => segmentRects[index]);
  const allMeasured =
    segments.length > 1 &&
    measuredRects.every((rect): rect is SegmentRect => Boolean(rect));
  const useSlidingPill = Boolean(scrollProgress && allMeasured);
  const inputRange = segments.map((_, index) => index);

  const pillTranslateX =
    useSlidingPill && scrollProgress
      ? scrollProgress.interpolate({
          inputRange,
          outputRange: (measuredRects as SegmentRect[]).map((rect) => rect.x),
          extrapolate: "clamp",
        })
      : undefined;

  const pillWidth =
    useSlidingPill && scrollProgress
      ? scrollProgress.interpolate({
          inputRange,
          outputRange: (measuredRects as SegmentRect[]).map(
            (rect) => rect.width,
          ),
          extrapolate: "clamp",
        })
      : undefined;

  return (
    <View
      pointerEvents='box-none'
      style={[
        styles.outerWrapper,
        {
          top: topInset + WATCHING_CAPSULE_TOP_GAP,
          paddingHorizontal: horizontalPadding,
        },
      ]}
    >
      <View testID='watching-segment-capsule' style={styles.capsule}>
        <View style={styles.row} accessibilityRole='tablist'>
          {useSlidingPill && pillTranslateX && pillWidth ? (
            <Animated.View
              pointerEvents='none'
              style={[
                styles.slidingPill,
                {
                  width: pillWidth,
                  transform: [{ translateX: pillTranslateX }],
                },
              ]}
            />
          ) : null}
          {segments.map((segment, index) => {
            const isActive = segment.key === activeKey;
            return (
              <Pressable
                key={segment.key}
                testID={`watching-segment-${segment.key}`}
                accessibilityRole='tab'
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={segment.label}
                onLayout={(event) => handleSegmentLayout(index, event)}
                onPress={() => {
                  if (isActive) return;
                  void Haptics.selectionAsync().catch(() => {});
                  onSelect(segment.key);
                }}
                style={({ pressed }) => [
                  styles.segmentButton,
                  !useSlidingPill && isActive && styles.segmentButtonActive,
                  pressed && !isActive && styles.segmentButtonPressed,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.label,
                    {
                      color: isActive
                        ? FLOATING_TAB_BAR_COLORS.activeForeground
                        : FLOATING_TAB_BAR_COLORS.inactiveForeground,
                    },
                    isActive && styles.labelActive,
                  ]}
                >
                  {segment.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "flex-start",
    zIndex: 40,
  },
  capsule: {
    alignSelf: "flex-start",
    height: WATCHING_CAPSULE_HEIGHT,
    borderRadius: WATCHING_CAPSULE_RADIUS,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    overflow: "hidden",
    padding: WATCHING_CAPSULE_PADDING,
  },
  row: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    position: "relative",
    gap: 2,
  },
  slidingPill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: (WATCHING_CAPSULE_HEIGHT - WATCHING_CAPSULE_PADDING * 2) / 2,
    backgroundColor: FLOATING_TAB_BAR_COLORS.activePillBackground,
  },
  segmentButton: {
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: (WATCHING_CAPSULE_HEIGHT - WATCHING_CAPSULE_PADDING * 2) / 2,
    paddingHorizontal: 14,
  },
  segmentButtonActive: {
    backgroundColor: FLOATING_TAB_BAR_COLORS.activePillBackground,
  },
  segmentButtonPressed: {
    opacity: 0.72,
  },
  label: {
    fontSize: 13,
    fontWeight: "500",
    letterSpacing: 0.1,
  },
  labelActive: {
    fontWeight: "600",
  },
});
