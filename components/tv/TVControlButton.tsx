import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { type FC, useCallback, useEffect, useRef } from "react";
import {
  Pressable,
  Animated as RNAnimated,
  StyleSheet,
  type ViewInstance,
} from "react-native";
import { PLAYER_THEME } from "@/components/video-player/controls/constants";
import { HillsTheme } from "@/constants/Colors";
import { requestTVFocus } from "@/utils/requestTVFocus";
import { scaleSize } from "@/utils/scaleSize";
import { useTVFocusAnimation } from "./hooks/useTVFocusAnimation";

export type TVControlButtonProps = (
  | { icon: keyof typeof Ionicons.glyphMap; materialIcon?: never }
  | { icon?: never; materialIcon: keyof typeof MaterialIcons.glyphMap }
) & {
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
  nextFocusUp?: number;
  nextFocusDown?: number;
};

export const TVControlButton: FC<TVControlButtonProps> = ({
  icon,
  materialIcon,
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
  nextFocusUp,
  nextFocusDown,
}) => {
  const { focused, handleFocus, handleBlur, animatedStyle } =
    useTVFocusAnimation({
      scaleAmount: variant === "pill" ? 1.08 : 1.1,
      duration: 120,
    });
  const buttonRef = useRef<ViewInstance | null>(null);
  const bindRef = useCallback(
    (view: ViewInstance | null) => {
      buttonRef.current = view;
      refSetter?.(view);
    },
    [refSetter],
  );
  const preferred = hasTVPreferredFocus && !disabled && focusable;

  useEffect(() => {
    if (!preferred) return;
    const frame = requestAnimationFrame(() =>
      requestTVFocus(buttonRef.current),
    );
    return () => cancelAnimationFrame(frame);
  }, [preferred]);

  const iconColor = focused
    ? HillsTheme.accentForeground
    : disabled
      ? PLAYER_THEME.ICON_DISABLED
      : PLAYER_THEME.TEXT_PRIMARY;

  const isPillItem = variant === "pill";

  return (
    <Pressable
      ref={bindRef}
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
      nextFocusUp={nextFocusUp}
      nextFocusDown={nextFocusDown}
      hasTVPreferredFocus={preferred}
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
        {materialIcon ? (
          <MaterialIcons
            name={materialIcon}
            size={scaleSize(size)}
            color={iconColor}
          />
        ) : (
          <Ionicons name={icon} size={scaleSize(size)} color={iconColor} />
        )}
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
