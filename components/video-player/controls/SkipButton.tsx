import { Ionicons } from "@expo/vector-icons";
import type React from "react";
import { Pressable, StyleSheet, View, type ViewProps } from "react-native";
import { Text } from "@/components/common/Text";
import { PLAYER_THEME } from "./constants";

interface SkipButtonProps extends ViewProps {
  onPress: () => void;
  showButton: boolean;
  buttonText: string;
}

const SkipButton: React.FC<SkipButtonProps> = ({
  onPress,
  showButton,
  buttonText,
  ...props
}) => {
  return (
    <View className={showButton ? "flex" : "hidden"} {...props}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.pill, pressed && styles.pillPressed]}
        accessibilityRole='button'
      >
        <Text style={styles.label}>{buttonText}</Text>
        <Ionicons
          name='play-forward'
          size={14}
          color={PLAYER_THEME.TEXT_PRIMARY}
        />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderColor: PLAYER_THEME.BORDER,
    borderWidth: 0.5,
    borderRadius: 999,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  pillPressed: {
    backgroundColor: PLAYER_THEME.SURFACE_PRESSED,
    transform: [{ scale: 0.96 }],
  },
  label: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: "600",
  },
});

export default SkipButton;
