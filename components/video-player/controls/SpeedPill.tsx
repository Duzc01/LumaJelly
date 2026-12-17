import { Ionicons } from "@expo/vector-icons";
import { type FC, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/common/Text";
import { useHaptic } from "@/hooks/useHaptic";
import {
  PLAYER_PILL,
  PLAYER_THEME,
  SPEED_MAX,
  SPEED_MIN,
  SPEED_PRESETS,
  SPEED_STEP,
} from "./constants";
import { type PlayerPopoverItem, PlayerPopoverMenu } from "./PlayerPopoverMenu";
import { PlaybackSpeedScope } from "./utils/playback-speed-settings";

interface SpeedPillProps {
  playbackSpeed: number;
  setPlaybackSpeed?: (speed: number, scope: PlaybackSpeedScope) => void;
}

const clampSpeed = (speed: number) =>
  Math.round(Math.min(SPEED_MAX, Math.max(SPEED_MIN, speed)) * 100) / 100;

const formatSpeed = (speed: number) =>
  Number.isInteger(speed) || Math.abs((speed * 10) % 1) < 0.001
    ? `${speed.toFixed(1)}×`
    : `${speed}×`;

export const SpeedPill: FC<SpeedPillProps> = ({
  playbackSpeed,
  setPlaybackSpeed,
}) => {
  const { t } = useTranslation();
  const lightHaptic = useHaptic("light");

  const speedItems = useMemo<PlayerPopoverItem[]>(() => {
    if (!setPlaybackSpeed) return [];
    return SPEED_PRESETS.map((preset) => ({
      type: "action" as const,
      id: `speed-${preset}`,
      label: formatSpeed(preset),
      selected: Math.abs(playbackSpeed - preset) < 0.01,
      onPress: () => {
        lightHaptic();
        setPlaybackSpeed(preset, PlaybackSpeedScope.All);
      },
    }));
  }, [playbackSpeed, setPlaybackSpeed, lightHaptic]);

  if (!setPlaybackSpeed) return null;

  const handleStep = (delta: number) => {
    lightHaptic();
    const next = clampSpeed(playbackSpeed + delta);
    if (next !== playbackSpeed) {
      setPlaybackSpeed(next, PlaybackSpeedScope.All);
    }
  };

  const formatted = formatSpeed(playbackSpeed);
  const isModified = Math.abs(playbackSpeed - 1.0) > 0.01;

  return (
    <View style={styles.pill} testID='center-right-pill'>
      <Pressable
        onPress={() => handleStep(SPEED_STEP)}
        disabled={playbackSpeed >= SPEED_MAX}
        style={({ pressed }) => [
          styles.button,
          pressed && styles.buttonPressed,
          playbackSpeed >= SPEED_MAX && styles.disabled,
        ]}
        accessibilityRole='button'
        accessibilityLabel={t("player.menu.speed")}
        hitSlop={4}
      >
        <Ionicons name='add' size={16} color={PLAYER_THEME.TEXT_PRIMARY} />
      </Pressable>

      <PlayerPopoverMenu
        title={t("player.menu.speed")}
        items={speedItems}
        placement='left-center'
        size='compact'
        accessibilityLabel={`${t("player.menu.speed")} ${formatted}`}
        testID='speed-pill-menu'
        trigger={
          <View
            style={styles.labelButton}
            accessibilityLabel={`${t("player.menu.speed")} ${formatted}`}
          >
            <Text style={[styles.label, isModified && styles.labelModified]}>
              {formatted}
            </Text>
          </View>
        }
      />

      <Pressable
        onPress={() => handleStep(-SPEED_STEP)}
        disabled={playbackSpeed <= SPEED_MIN}
        style={({ pressed }) => [
          styles.button,
          pressed && styles.buttonPressed,
          playbackSpeed <= SPEED_MIN && styles.disabled,
        ]}
        accessibilityRole='button'
        accessibilityLabel={t("player.menu.speed")}
        hitSlop={4}
      >
        <Ionicons name='remove' size={16} color={PLAYER_THEME.TEXT_PRIMARY} />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: {
    backgroundColor: PLAYER_THEME.SURFACE,
    borderColor: PLAYER_THEME.BORDER,
    borderWidth: PLAYER_PILL.BORDER_WIDTH,
    borderRadius: PLAYER_PILL.RADIUS,
    width: PLAYER_PILL.HEIGHT,
    paddingVertical: 4,
    alignItems: "center",
    gap: 1,
  },
  button: {
    width: PLAYER_PILL.BUTTON_SIZE,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
  },
  buttonPressed: {
    backgroundColor: PLAYER_THEME.SURFACE_PRESSED,
    transform: [{ scale: 0.94 }],
  },
  labelButton: {
    minWidth: 32,
    paddingVertical: 3,
    paddingHorizontal: 2,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  label: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 10.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  labelModified: {
    color: PLAYER_THEME.ACCENT,
  },
  disabled: {
    opacity: 0.35,
  },
});
