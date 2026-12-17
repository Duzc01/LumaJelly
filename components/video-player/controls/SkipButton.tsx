import type React from "react";
import {
  StyleSheet,
  TouchableOpacity,
  View,
  type ViewProps,
} from "react-native";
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
      <TouchableOpacity
        onPress={onPress}
        style={styles.pill}
        activeOpacity={0.78}
      >
        <Text style={styles.label}>{buttonText}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: {
    backgroundColor: PLAYER_THEME.SURFACE,
    borderColor: PLAYER_THEME.BORDER,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  label: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
});

export default SkipButton;
