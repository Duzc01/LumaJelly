import React from "react";
import { Animated, Pressable } from "react-native";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import { useScaledTVTypography } from "@/constants/TVTypography";
import { scaleSize } from "@/utils/scaleSize";
import { useTVFocusAnimation } from "./hooks/useTVFocusAnimation";

export interface TVTabButtonProps {
  label: string;
  active: boolean;
  onSelect: () => void;
  hasTVPreferredFocus?: boolean;
  switchOnFocus?: boolean;
  disabled?: boolean;
  testID?: string;
}

export const TVTabButton: React.FC<TVTabButtonProps> = ({
  label,
  active,
  onSelect,
  hasTVPreferredFocus = false,
  switchOnFocus = false,
  disabled = false,
  testID,
}) => {
  const typography = useScaledTVTypography();
  const { focused, handleFocus, handleBlur, animatedStyle } =
    useTVFocusAnimation({
      scaleAmount: 1.05,
      duration: 120,
      onFocus: switchOnFocus ? onSelect : undefined,
    });

  return (
    <Pressable
      testID={testID}
      accessibilityRole='tab'
      accessibilityState={{ selected: active }}
      onPress={onSelect}
      onFocus={handleFocus}
      onBlur={handleBlur}
      hasTVPreferredFocus={hasTVPreferredFocus && !disabled}
      disabled={disabled}
      focusable={!disabled}
    >
      <Animated.View
        style={[
          animatedStyle,
          {
            backgroundColor: focused
              ? HillsTheme.accentSolid
              : active
                ? HillsTheme.accentSoft
                : "transparent",
            borderColor: focused
              ? HillsTheme.accentSolid
              : active
                ? HillsTheme.accentBorder
                : "transparent",
            borderWidth: 1,
            paddingHorizontal: scaleSize(20),
            paddingVertical: scaleSize(10),
            borderRadius: scaleSize(999),
          },
        ]}
      >
        <Text
          style={{
            fontSize: typography.callout,
            color: focused
              ? HillsTheme.accentForeground
              : active
                ? HillsTheme.textPrimary
                : HillsTheme.textSecondary,
            fontWeight: focused || active ? "600" : "400",
          }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
};
