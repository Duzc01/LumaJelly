import { Ionicons } from "@expo/vector-icons";
import type { FC } from "react";
import {
  Pressable,
  Animated as RNAnimated,
  StyleSheet,
  type ViewInstance,
} from "react-native";
import { PLAYER_THEME } from "@/components/video-player/controls/constants";
import { HillsTheme } from "@/constants/Colors";
import { scaleSize } from "@/utils/scaleSize";
import { useTVFocusAnimation } from "./hooks/useTVFocusAnimation";

export interface TVControlButtonProps {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  onLongPress?: () => void;
  onPressOut?: () => void;
  disabled?: boolean;
  active?: boolean;
  variant?: "pill" | "circle";
  accessibilityLabel?: string;
  testID?: string;
  hasTVPreferredFocus?: boolean;
  size?: number;
  delayLongPress?: number;
  /** Callback ref setter for focus guide destination pattern */
  refSetter?: (ref: ViewInstance | null) => void;
  /**
   * Whether this button can receive TV focus. Defaults to true.
   * Set to false while the controls are hidden so the native TV focus
   * engine can't strand focus on an invisible (opacity 0) button.
   */
  focusable?: boolean;
}

export const TVControlButton: FC<TVControlButtonProps> = ({
  icon,
  onPress,
  onLongPress,
  onPressOut,
  disabled,
  active = false,
  variant = "circle",
  accessibilityLabel,
  testID,
  hasTVPreferredFocus,
  size = 32,
  delayLongPress = 300,
  refSetter,
  focusable = true,
}) => {
  const { focused, handleFocus, handleBlur, animatedStyle } =
    useTVFocusAnimation({
      scaleAmount: variant === "pill" ? 1.08 : 1.1,
      duration: 120,
    });

  const iconColor = focused
    ? HillsTheme.accentForeground
    : disabled
      ? PLAYER_THEME.ICON_DISABLED
      : PLAYER_THEME.TEXT_PRIMARY;

  const isPillItem = variant === "pill";

  return (
    <Pressable
      ref={refSetter}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressOut={onPressOut}
      delayLongPress={delayLongPress}
      onFocus={handleFocus}
      onBlur={handleBlur}
      disabled={disabled}
      focusable={focusable && !disabled}
      hasTVPreferredFocus={hasTVPreferredFocus && !disabled && focusable}
    >
      <RNAnimated.View
        style={[
          isPillItem ? styles.pillItem : styles.button,
          animatedStyle,
          {
            backgroundColor: focused
              ? HillsTheme.accentSolid
              : active
                ? PLAYER_THEME.POPOVER_ROW_SELECTED
                : isPillItem
                  ? "transparent"
                  : PLAYER_THEME.SURFACE,
            borderColor: focused
              ? HillsTheme.accentSolid
              : active
                ? "rgba(255,255,255,0.28)"
                : isPillItem
                  ? "transparent"
                  : PLAYER_THEME.BORDER,
            opacity: disabled ? 0.42 : 1,
          },
        ]}
      >
        <Ionicons name={icon} size={scaleSize(size)} color={iconColor} />
      </RNAnimated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    width: scaleSize(58),
    height: scaleSize(58),
    borderRadius: scaleSize(29),
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  pillItem: {
    width: scaleSize(52),
    height: scaleSize(52),
    borderRadius: scaleSize(26),
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});
