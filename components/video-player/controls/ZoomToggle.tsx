import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useHaptic } from "@/hooks/useHaptic";
import { ICON_SIZES, PLAYER_PILL, PLAYER_THEME } from "./constants";

interface ZoomToggleProps {
  isZoomedToFill: boolean;
  onToggle: () => void;
  disabled?: boolean;
}

export const ZoomToggle: React.FC<ZoomToggleProps> = ({
  isZoomedToFill,
  onToggle,
  disabled = false,
}) => {
  const lightHapticFeedback = useHaptic("light");

  const handlePress = () => {
    if (disabled) return;
    lightHapticFeedback();
    onToggle();
  };

  // Hide on TV platforms
  if (Platform.isTV) return null;

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled}
      accessibilityRole='button'
      accessibilityLabel={isZoomedToFill ? "Fit to screen" : "Zoom to fill"}
      style={({ pressed }) => [
        styles.button,
        isZoomedToFill && styles.activeButton,
        pressed && styles.buttonPressed,
      ]}
    >
      <View style={{ opacity: disabled ? 0.5 : 1 }}>
        <Ionicons
          name={isZoomedToFill ? "contract-outline" : "expand-outline"}
          size={ICON_SIZES.HEADER}
          color={PLAYER_THEME.TEXT_PRIMARY}
        />
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    width: PLAYER_PILL.BUTTON_SIZE,
    height: PLAYER_PILL.BUTTON_SIZE,
    borderRadius: PLAYER_PILL.BUTTON_RADIUS,
    alignItems: "center",
    justifyContent: "center",
  },
  activeButton: {
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  buttonPressed: {
    backgroundColor: PLAYER_THEME.SURFACE_PRESSED,
    transform: [{ scale: 0.94 }],
  },
});
