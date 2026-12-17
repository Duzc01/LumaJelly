import * as Haptics from "expo-haptics";
import { type ComponentRef, type RefObject, useState } from "react";
import {
  Animated,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { GlassSurface } from "@/components/common/GlassSurface";
import {
  FLOATING_TAB_BAR_COLORS,
  FLOATING_TAB_BAR_HORIZONTAL_MARGIN,
  FLOATING_TAB_BAR_MAX_WIDTH,
} from "@/constants/BottomNav";

export type WatchingSegmentKey = "continue" | "favorites";

export interface WatchingSegmentOption {
  key: WatchingSegmentKey;
  label: string;
}

export const WATCHING_CAPSULE_HEIGHT = 44;
export const WATCHING_CAPSULE_RADIUS = WATCHING_CAPSULE_HEIGHT / 2;
export const WATCHING_CAPSULE_TOP_GAP = 6;

interface Props {
  segments: WatchingSegmentOption[];
  activeKey: WatchingSegmentKey;
  onSelect: (key: WatchingSegmentKey) => void;
  scrollProgress?: Animated.Value;
  topInset: number;
  horizontalInset?: number;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}

/**
 * Floating top glass capsule segmented control matching FloatingTabBar.
 * Uses HyperOS 4 Liquid Glass on Xiaomi Android, expo-glass-effect on iOS 26+,
 * and BlurView / translucent dark glass fallback elsewhere.
 */
export const WatchingSegmentCapsule: React.FC<Props> = ({
  segments,
  activeKey,
  onSelect,
  scrollProgress,
  topInset,
  horizontalInset = 0,
  blurTarget,
}) => {
  const [rowWidth, setRowWidth] = useState(0);
  const horizontalPadding = Math.max(
    FLOATING_TAB_BAR_HORIZONTAL_MARGIN - 4,
    horizontalInset,
  );
  const segmentCount = Math.max(segments.length, 1);
  const segmentWidth = rowWidth / segmentCount;
  const useSlidingPill = Boolean(
    scrollProgress && rowWidth > 0 && segments.length > 1,
  );

  const handleRowLayout = (event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    if (nextWidth > 0 && nextWidth !== rowWidth) {
      setRowWidth(nextWidth);
    }
  };

  const pillTranslateX =
    useSlidingPill && scrollProgress
      ? scrollProgress.interpolate({
          inputRange: [0, segments.length - 1],
          outputRange: [0, (segments.length - 1) * segmentWidth],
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
      <View style={styles.shadowShell}>
        <GlassSurface
          testID='watching-segment-capsule'
          blurTarget={blurTarget}
          cornerRadius={WATCHING_CAPSULE_RADIUS}
          intensity={Platform.OS === "ios" ? 68 : 62}
          tint={Platform.OS === "ios" ? "systemChromeMaterialDark" : "dark"}
          iosTintColor={FLOATING_TAB_BAR_COLORS.iosLiquidGlassTint}
          overlayColor={
            Platform.OS === "ios"
              ? FLOATING_TAB_BAR_COLORS.iosBlurOverlay
              : FLOATING_TAB_BAR_COLORS.androidBlurOverlay
          }
          style={styles.capsule}
        >
          <View
            style={styles.row}
            accessibilityRole='tablist'
            onLayout={handleRowLayout}
          >
            {useSlidingPill && pillTranslateX ? (
              <Animated.View
                pointerEvents='none'
                style={[
                  styles.slidingPill,
                  {
                    width: segmentWidth,
                    transform: [{ translateX: pillTranslateX }],
                  },
                ]}
              />
            ) : null}
            {segments.map((segment) => {
              const isActive = segment.key === activeKey;
              return (
                <Pressable
                  key={segment.key}
                  testID={`watching-segment-${segment.key}`}
                  accessibilityRole='tab'
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={segment.label}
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
        </GlassSurface>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 40,
  },
  shadowShell: {
    width: "100%",
    maxWidth: FLOATING_TAB_BAR_MAX_WIDTH,
    borderRadius: WATCHING_CAPSULE_RADIUS,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.52,
    shadowRadius: 22,
    elevation: 18,
  },
  capsule: {
    width: "100%",
    height: WATCHING_CAPSULE_HEIGHT,
    borderRadius: WATCHING_CAPSULE_RADIUS,
    borderWidth: 1,
    borderColor: FLOATING_TAB_BAR_COLORS.border,
    overflow: "hidden",
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  row: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    position: "relative",
  },
  slidingPill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: (WATCHING_CAPSULE_HEIGHT - 8) / 2,
    backgroundColor: FLOATING_TAB_BAR_COLORS.activePillBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: FLOATING_TAB_BAR_COLORS.activePillBorder,
  },
  segmentButton: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: (WATCHING_CAPSULE_HEIGHT - 8) / 2,
    paddingHorizontal: 6,
  },
  segmentButtonActive: {
    backgroundColor: FLOATING_TAB_BAR_COLORS.activePillBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: FLOATING_TAB_BAR_COLORS.activePillBorder,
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
    fontWeight: "700",
  },
});
