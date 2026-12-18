import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { type FC, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { Slider } from "react-native-awesome-slider";
import { useSharedValue } from "react-native-reanimated";
import { Text } from "@/components/common/Text";
import {
  formatSkipClock,
  isIntroRangeValid,
  type ManualSkipMode,
  SKIP_INTRO_MAX_SECONDS,
  SKIP_OUTRO_MAX_SECONDS,
  useSkipIntroOutroConfig,
} from "@/utils/seriesSkipIntroOutro";
import { PLAYER_PILL, PLAYER_THEME } from "./constants";
import { PlayerSideDrawer } from "./PlayerSideDrawer";

interface SkipTimeControlProps {
  label: string;
  valueSec: number;
  maxSec: number;
  setFromPositionLabel: string;
  canSetFromPosition: boolean;
  onSetFromPosition: () => void;
  onChangeSec: (nextSec: number) => void;
  testIDPrefix: string;
}

const SkipTimeControl: FC<SkipTimeControlProps> = ({
  label,
  valueSec,
  maxSec,
  setFromPositionLabel,
  canSetFromPosition,
  onSetFromPosition,
  onChangeSec,
  testIDPrefix,
}) => {
  const progress = useSharedValue(valueSec);
  const min = useSharedValue(0);
  const max = useSharedValue(maxSec);

  useEffect(() => {
    progress.value = valueSec;
  }, [progress, valueSec]);

  const step = (delta: number) => {
    const next = Math.min(maxSec, Math.max(0, valueSec + delta));
    progress.value = next;
    onChangeSec(next);
  };

  return (
    <View style={styles.timeCard}>
      <View style={styles.timeHeaderRow}>
        <Text style={styles.timeLabel}>{label}</Text>
        <Text style={styles.timeValue} testID={`${testIDPrefix}-value`}>
          {formatSkipClock(valueSec)}
        </Text>
      </View>

      <View style={styles.sliderRow}>
        <Pressable
          onPress={() => step(-5)}
          style={({ pressed }) => [
            styles.stepButton,
            pressed && styles.buttonPressed,
          ]}
          accessibilityRole='button'
          accessibilityLabel={`${label} -5s`}
          testID={`${testIDPrefix}-minus-5`}
        >
          <Text style={styles.stepButtonText}>-5</Text>
        </Pressable>
        <Pressable
          onPress={() => step(-1)}
          style={({ pressed }) => [
            styles.stepButton,
            pressed && styles.buttonPressed,
          ]}
          accessibilityRole='button'
          accessibilityLabel={`${label} -1s`}
          testID={`${testIDPrefix}-minus-1`}
        >
          <Text style={styles.stepButtonText}>-1</Text>
        </Pressable>

        <View style={styles.sliderContainer}>
          <Slider
            progress={progress}
            minimumValue={min}
            maximumValue={max}
            sliderHeight={4}
            thumbWidth={16}
            renderBubble={() => null}
            renderMark={() => null}
            onValueChange={(nextValue) => onChangeSec(Math.round(nextValue))}
            containerStyle={styles.sliderTrack}
            theme={{
              minimumTrackTintColor: "#FFFFFF",
              maximumTrackTintColor: "rgba(255, 255, 255, 0.22)",
              bubbleBackgroundColor: "#FFFFFF",
              cacheTrackTintColor: "transparent",
            }}
          />
        </View>

        <Pressable
          onPress={() => step(1)}
          style={({ pressed }) => [
            styles.stepButton,
            pressed && styles.buttonPressed,
          ]}
          accessibilityRole='button'
          accessibilityLabel={`${label} +1s`}
          testID={`${testIDPrefix}-plus-1`}
        >
          <Text style={styles.stepButtonText}>+1</Text>
        </Pressable>
        <Pressable
          onPress={() => step(5)}
          style={({ pressed }) => [
            styles.stepButton,
            pressed && styles.buttonPressed,
          ]}
          accessibilityRole='button'
          accessibilityLabel={`${label} +5s`}
          testID={`${testIDPrefix}-plus-5`}
        >
          <Text style={styles.stepButtonText}>+5</Text>
        </Pressable>
      </View>

      <Pressable
        onPress={onSetFromPosition}
        disabled={!canSetFromPosition}
        style={({ pressed }) => [
          styles.positionChip,
          !canSetFromPosition && styles.disabledChip,
          pressed && canSetFromPosition && styles.buttonPressed,
        ]}
        accessibilityRole='button'
        testID={`${testIDPrefix}-set-current`}
      >
        <Ionicons
          name='locate-outline'
          size={14}
          color={PLAYER_THEME.TEXT_PRIMARY}
        />
        <Text style={styles.positionChipText} numberOfLines={1}>
          {setFromPositionLabel}
        </Text>
      </Pressable>
    </View>
  );
};

interface SkipIntroOutroPanelProps {
  item: BaseItemDto;
  currentTimeMs: number;
  durationMs: number;
  onClose: () => void;
}

export const SkipIntroOutroPanel: FC<SkipIntroOutroPanelProps> = ({
  item,
  currentTimeMs,
  durationMs,
  onClose,
}) => {
  const { t } = useTranslation();
  const { config, hasSavedConfig, updateConfig, resetConfig } =
    useSkipIntroOutroConfig(item);

  const currentSec = Math.max(0, Math.floor(currentTimeMs / 1000));
  const durationSec = Math.max(0, Math.floor(durationMs / 1000));
  const remainingSec = Math.max(0, durationSec - currentSec);
  const introInvalid = config.skipIntro && !isIntroRangeValid(config);

  const setMode = (skipMode: ManualSkipMode) => {
    updateConfig({ skipMode });
  };

  return (
    <PlayerSideDrawer
      title={t("player.skip_intro_outro.title")}
      onClose={onClose}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.toggleRow}>
          <Text style={styles.sectionLabel}>
            {t("player.skip_intro_outro.skip_intro")}
          </Text>
          <Switch
            value={config.skipIntro}
            onValueChange={(skipIntro) => updateConfig({ skipIntro })}
            trackColor={{
              false: "rgba(255, 255, 255, 0.20)",
              true: "rgba(255, 255, 255, 0.85)",
            }}
            thumbColor={config.skipIntro ? "#101114" : "#E5E7EB"}
            testID='skip-intro-toggle'
          />
        </View>

        {config.skipIntro && (
          <View style={styles.groupBody}>
            <SkipTimeControl
              label={t("player.skip_intro_outro.intro_start")}
              valueSec={config.introStartSec}
              maxSec={SKIP_INTRO_MAX_SECONDS}
              setFromPositionLabel={t(
                "player.skip_intro_outro.set_intro_start",
              )}
              canSetFromPosition
              onSetFromPosition={() =>
                updateConfig({
                  introStartSec: Math.min(SKIP_INTRO_MAX_SECONDS, currentSec),
                })
              }
              onChangeSec={(introStartSec) => updateConfig({ introStartSec })}
              testIDPrefix='skip-intro-start'
            />
            <SkipTimeControl
              label={t("player.skip_intro_outro.intro_end")}
              valueSec={config.introEndSec}
              maxSec={SKIP_INTRO_MAX_SECONDS}
              setFromPositionLabel={t("player.skip_intro_outro.set_intro_end")}
              canSetFromPosition
              onSetFromPosition={() =>
                updateConfig({
                  introEndSec: Math.min(SKIP_INTRO_MAX_SECONDS, currentSec),
                })
              }
              onChangeSec={(introEndSec) => updateConfig({ introEndSec })}
              testIDPrefix='skip-intro-end'
            />
            {introInvalid && (
              <Text style={styles.warningText} testID='skip-intro-invalid'>
                {t("player.skip_intro_outro.invalid_range")}
              </Text>
            )}
          </View>
        )}

        <View style={styles.divider} />

        <View style={styles.toggleRow}>
          <Text style={styles.sectionLabel}>
            {t("player.skip_intro_outro.skip_outro")}
          </Text>
          <Switch
            value={config.skipOutro}
            onValueChange={(skipOutro) => updateConfig({ skipOutro })}
            trackColor={{
              false: "rgba(255, 255, 255, 0.20)",
              true: "rgba(255, 255, 255, 0.85)",
            }}
            thumbColor={config.skipOutro ? "#101114" : "#E5E7EB"}
            testID='skip-outro-toggle'
          />
        </View>

        {config.skipOutro && (
          <View style={styles.groupBody}>
            <SkipTimeControl
              label={t("player.skip_intro_outro.outro_duration")}
              valueSec={config.outroDurationSec}
              maxSec={SKIP_OUTRO_MAX_SECONDS}
              setFromPositionLabel={t(
                "player.skip_intro_outro.set_outro_remaining",
              )}
              canSetFromPosition={durationSec > 0}
              onSetFromPosition={() =>
                updateConfig({
                  outroDurationSec: Math.min(
                    SKIP_OUTRO_MAX_SECONDS,
                    remainingSec,
                  ),
                })
              }
              onChangeSec={(outroDurationSec) =>
                updateConfig({ outroDurationSec })
              }
              testIDPrefix='skip-outro-duration'
            />
          </View>
        )}

        <View style={styles.divider} />

        <View style={styles.modeSection}>
          <Text style={styles.sectionLabel}>
            {t("player.skip_intro_outro.skip_mode")}
          </Text>
          <View style={styles.modeRow}>
            {(
              [
                ["ask", t("player.skip_intro_outro.mode_button")],
                ["auto", t("player.skip_intro_outro.mode_auto")],
              ] as const
            ).map(([mode, label]) => {
              const selected = config.skipMode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => setMode(mode)}
                  style={({ pressed }) => [
                    styles.modePill,
                    selected && styles.modePillSelected,
                    pressed && !selected && styles.buttonPressed,
                  ]}
                  accessibilityRole='button'
                  accessibilityState={{ selected }}
                  testID={`skip-mode-${mode}`}
                >
                  <Text
                    style={[
                      styles.modePillText,
                      selected && styles.modePillTextSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {hasSavedConfig && (
          <Pressable
            onPress={resetConfig}
            style={({ pressed }) => [
              styles.resetButton,
              pressed && styles.buttonPressed,
            ]}
            accessibilityRole='button'
            testID='skip-intro-outro-reset'
          >
            <Text style={styles.resetButtonText}>
              {t("library.filters.reset")}
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </PlayerSideDrawer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 40,
  },
  sectionLabel: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 14,
    fontWeight: "600",
  },
  groupBody: {
    gap: 10,
  },
  timeCard: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PLAYER_THEME.BORDER,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  timeHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  timeLabel: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 12,
    fontWeight: "500",
  },
  timeValue: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  sliderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sliderContainer: {
    flex: 1,
    height: 24,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  sliderTrack: {
    borderRadius: 999,
  },
  stepButton: {
    minWidth: 30,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.10)",
  },
  stepButtonText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 11,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  positionChip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 9,
    backgroundColor: "rgba(255, 255, 255, 0.10)",
  },
  disabledChip: {
    opacity: 0.4,
  },
  positionChipText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 12,
    fontWeight: "500",
  },
  warningText: {
    color: "#F87171",
    fontSize: 12,
    fontWeight: "500",
    paddingHorizontal: 4,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: PLAYER_THEME.POPOVER_DIVIDER,
    marginVertical: 2,
  },
  modeSection: {
    gap: 8,
  },
  modeRow: {
    flexDirection: "row",
    gap: 8,
  },
  modePill: {
    flex: 1,
    minHeight: 36,
    borderRadius: 10,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: PLAYER_PILL.BORDER_WIDTH,
    borderColor: "transparent",
  },
  modePillSelected: {
    backgroundColor: "#FFFFFF",
    borderColor: "#FFFFFF",
  },
  modePillText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 12,
    fontWeight: "600",
  },
  modePillTextSelected: {
    color: "#101114",
  },
  resetButton: {
    marginTop: 2,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.07)",
  },
  resetButtonText: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 12,
    fontWeight: "600",
  },
  buttonPressed: {
    backgroundColor: PLAYER_THEME.POPOVER_ROW_PRESSED,
  },
});
