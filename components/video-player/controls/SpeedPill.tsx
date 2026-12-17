import { Ionicons } from "@expo/vector-icons";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { Text } from "@/components/common/Text";
import { useHaptic } from "@/hooks/useHaptic";
import { PLAYER_THEME, SPEED_MAX, SPEED_MIN, SPEED_STEP } from "./constants";
import { PlaybackSpeedScope } from "./utils/playback-speed-settings";

interface SpeedPillProps {
  playbackSpeed: number;
  setPlaybackSpeed?: (speed: number, scope: PlaybackSpeedScope) => void;
}

const clampSpeed = (speed: number) =>
  Math.round(Math.min(SPEED_MAX, Math.max(SPEED_MIN, speed)) * 100) / 100;

export const SpeedPill: FC<SpeedPillProps> = ({
  playbackSpeed,
  setPlaybackSpeed,
}) => {
  const { t } = useTranslation();
  const lightHaptic = useHaptic("light");

  if (!setPlaybackSpeed) return null;

  const handleStep = (delta: number) => {
    lightHaptic();
    const next = clampSpeed(playbackSpeed + delta);
    if (next !== playbackSpeed) {
      setPlaybackSpeed(next, PlaybackSpeedScope.All);
    }
  };

  const handleReset = () => {
    if (playbackSpeed === 1.0) return;
    lightHaptic();
    setPlaybackSpeed(1.0, PlaybackSpeedScope.All);
  };

  const formatted = Number.isInteger(playbackSpeed)
    ? `${playbackSpeed.toFixed(1)}x`
    : `${playbackSpeed}x`;

  return (
    <View style={styles.pill}>
      <TouchableOpacity
        onPress={() => handleStep(SPEED_STEP)}
        disabled={playbackSpeed >= SPEED_MAX}
        style={[styles.button, playbackSpeed >= SPEED_MAX && styles.disabled]}
        accessibilityLabel={t("player.menu.speed")}
        hitSlop={6}
      >
        <Ionicons name='add' size={18} color='white' />
      </TouchableOpacity>
      <TouchableOpacity
        onPress={handleReset}
        style={styles.labelButton}
        accessibilityLabel={`${t("player.menu.speed")} ${formatted}`}
      >
        <Text style={styles.label}>{formatted}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => handleStep(-SPEED_STEP)}
        disabled={playbackSpeed <= SPEED_MIN}
        style={[styles.button, playbackSpeed <= SPEED_MIN && styles.disabled]}
        accessibilityLabel={t("player.menu.speed")}
        hitSlop={6}
      >
        <Ionicons name='remove' size={18} color='white' />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: {
    backgroundColor: PLAYER_THEME.SURFACE,
    borderColor: PLAYER_THEME.BORDER,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 2,
  },
  button: {
    width: 34,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
  },
  labelButton: {
    paddingVertical: 3,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  disabled: {
    opacity: 0.35,
  },
});
