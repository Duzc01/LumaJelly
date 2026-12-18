import type React from "react";
import { useState } from "react";
import {
  Pressable,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Text } from "@/components/common/Text";
import { usePrivateModeTapTrigger } from "@/hooks/usePrivateModeTapTrigger";
import { scaleSize } from "@/utils/scaleSize";

export interface TVSecretTitleTriggerProps {
  title: string;
  onTogglePrivateMode: () => void;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export const TVSecretTitleTrigger: React.FC<TVSecretTitleTriggerProps> = ({
  title,
  onTogglePrivateMode,
  disabled = false,
  testID,
  style,
  textStyle,
}) => {
  const [focused, setFocused] = useState(false);
  const handlePress = usePrivateModeTapTrigger(onTogglePrivateMode);

  return (
    <Pressable
      testID={testID}
      accessibilityRole='header'
      accessibilityLabel={title}
      onPress={handlePress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      disabled={disabled}
      focusable={!disabled}
      style={[
        {
          alignSelf: "flex-start",
          borderRadius: scaleSize(12),
          paddingHorizontal: scaleSize(12),
          paddingVertical: scaleSize(6),
          marginLeft: -scaleSize(12),
          borderWidth: 2,
          borderColor: focused ? "rgba(255, 255, 255, 0.85)" : "transparent",
          backgroundColor: focused
            ? "rgba(255, 255, 255, 0.12)"
            : "transparent",
        },
        style,
      ]}
    >
      <Text style={textStyle}>{title}</Text>
    </Pressable>
  );
};
