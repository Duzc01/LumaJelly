import React from "react";
import { Animated, Pressable, View, type ViewInstance } from "react-native";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import { useScaledTVTypography } from "@/constants/TVTypography";
import { scaleSize } from "@/utils/scaleSize";
import { useTVFocusAnimation } from "./hooks/useTVFocusAnimation";

export interface TVOptionButtonProps {
  label: string;
  value: string;
  onPress: () => void;
  hasTVPreferredFocus?: boolean;
  maxWidth?: number;
}

export const TVOptionButton = React.forwardRef<
  ViewInstance,
  TVOptionButtonProps
>(({ label, value, onPress, hasTVPreferredFocus, maxWidth }, ref) => {
  const typography = useScaledTVTypography();
  const { focused, handleFocus, handleBlur, animatedStyle } =
    useTVFocusAnimation({ scaleAmount: 1.02, duration: 120 });

  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      onFocus={handleFocus}
      onBlur={handleBlur}
      hasTVPreferredFocus={hasTVPreferredFocus}
    >
      <Animated.View style={[animatedStyle]}>
        {focused ? (
          <View
            style={{
              backgroundColor: HillsTheme.accentSolid,
              borderRadius: scaleSize(12),
              borderWidth: 1,
              borderColor: HillsTheme.accentSolid,
              paddingVertical: scaleSize(10),
              paddingHorizontal: scaleSize(16),
              flexDirection: "row",
              alignItems: "center",
              gap: scaleSize(8),
              maxWidth,
              shadowColor: "#fff",
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.5,
              shadowRadius: scaleSize(12),
            }}
          >
            <Text
              style={{
                fontSize: typography.callout,
                color: "#4B5563",
                flexShrink: 0,
              }}
            >
              {label}
            </Text>
            <Text
              style={{
                fontSize: typography.callout,
                color: HillsTheme.accentForeground,
                fontWeight: "600",
                flexShrink: 1,
              }}
              numberOfLines={1}
            >
              {value}
            </Text>
          </View>
        ) : (
          <View
            style={{
              backgroundColor: HillsTheme.surface,
              borderRadius: scaleSize(12),
              borderWidth: 1,
              borderColor: HillsTheme.border,
              paddingVertical: scaleSize(10),
              paddingHorizontal: scaleSize(16),
              flexDirection: "row",
              alignItems: "center",
              gap: scaleSize(8),
              maxWidth,
            }}
          >
            <Text
              style={{
                fontSize: typography.callout,
                color: HillsTheme.textSecondary,
                flexShrink: 0,
              }}
            >
              {label}
            </Text>
            <Text
              style={{
                fontSize: typography.callout,
                color: HillsTheme.textPrimary,
                fontWeight: "600",
                flexShrink: 1,
              }}
              numberOfLines={1}
            >
              {value}
            </Text>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
});
