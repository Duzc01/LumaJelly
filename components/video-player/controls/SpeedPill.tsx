import { Ionicons } from "@expo/vector-icons";
import { type FC, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/common/Text";
import {
  type OptionGroup,
  PlatformDropdown,
} from "@/components/PlatformDropdown";
import { useHaptic } from "@/hooks/useHaptic";
import {
  PLAYER_THEME,
  SPEED_MAX,
  SPEED_MIN,
  SPEED_PRESETS,
  SPEED_STEP,
} from "./constants";
import { PlaybackSpeedScope } from "./utils/playback-speed-settings";

interface SpeedPillProps {
  playbackSpeed: number;
  setPlaybackSpeed?: (speed: number, scope: PlaybackSpeedScope) => void;
}

const clampSpeed = (speed: number) =>
  Math.round(Math.min(SPEED_MAX, Math.max(SPEED_MIN, speed)) * 100) / 100;

const formatSpeed = (speed: number) =>
  Number.isInteger(speed) || Math.abs((speed * 10) % 1) < 0.001
    ? `${speed.toFixed(1)}x`
    : `${speed}x`;

export const SpeedPill: FC<SpeedPillProps> = ({
  playbackSpeed,
  setPlaybackSpeed,
}) => {
  const { t } = useTranslation();
  const lightHaptic = useHaptic("light");

  const speedGroups = useMemo<OptionGroup[]>(() => {
    if (!setPlaybackSpeed) return [];
    return [
      {
        title: t("player.menu.speed"),
        options: SPEED_PRESETS.map((preset) => ({
          type: "radio" as const,
          label: formatSpeed(preset),
          value: preset.toString(),
          selected: Math.abs(playbackSpeed - preset) < 0.01,
          onPress: () => {
            lightHaptic();
            setPlaybackSpeed(preset, PlaybackSpeedScope.All);
          },
        })),
      },
    ];
  }, [playbackSpeed, setPlaybackSpeed, lightHaptic, t]);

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
    <View style={styles.pill}>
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

      <PlatformDropdown
        title={t("player.menu.speed")}
        groups={speedGroups}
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
        bottomSheetConfig={{ enablePanDownToClose: true }}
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
    borderWidth: 0.5,
    borderRadius: 18,
    width: 36,
    paddingVertical: 3,
    alignItems: "center",
    gap: 1,
  },
  button: {
    width: 32,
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
