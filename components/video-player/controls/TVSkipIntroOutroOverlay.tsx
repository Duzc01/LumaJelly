import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import React from "react";
import { useTranslation } from "react-i18next";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TVFocusGuideView,
  View,
} from "react-native";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import { useScaledTVTypography } from "@/constants/TVTypography";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useTVBackPress } from "@/hooks/useTVBackPress";
import { scaleSize } from "@/utils/scaleSize";
import {
  formatSkipClock,
  isIntroRangeValid,
  type ManualSkipMode,
  SKIP_INTRO_MAX_SECONDS,
  SKIP_OUTRO_MAX_SECONDS,
  useSkipIntroOutroConfig,
} from "@/utils/seriesSkipIntroOutro";

interface TVSkipIntroOutroOverlayProps {
  item: BaseItemDto;
  currentTimeSec: number;
  durationSec: number;
  onClose: () => void;
}

interface PillActionProps {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  hasTVPreferredFocus?: boolean;
  onPress: () => void;
  testID?: string;
}

const TVSkipPillButton: React.FC<PillActionProps> = ({
  label,
  selected = false,
  disabled = false,
  hasTVPreferredFocus = false,
  onPress,
  testID,
}) => {
  const typography = useScaledTVTypography();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hasTVPreferredFocus={hasTVPreferredFocus}
      accessibilityRole='button'
      testID={testID}
      style={({ focused }) => [
        styles.pillButton,
        selected && styles.pillButtonSelected,
        focused && styles.pillButtonFocused,
        disabled && styles.pillButtonDisabled,
      ]}
    >
      {({ focused }) => (
        <Text
          style={{
            fontSize: typography.callout,
            fontWeight: focused || selected ? "700" : "500",
            color: focused
              ? HillsTheme.accentForeground
              : HillsTheme.textPrimary,
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
};

interface TimeStepperRowProps {
  label: string;
  valueSec: number;
  maxSec: number;
  setFromPositionLabel: string;
  canSetFromPosition: boolean;
  onSetFromPosition: () => void;
  onChangeSec: (nextSec: number) => void;
  testIDPrefix: string;
}

const TVSkipTimeStepper: React.FC<TimeStepperRowProps> = ({
  label,
  valueSec,
  maxSec,
  setFromPositionLabel,
  canSetFromPosition,
  onSetFromPosition,
  onChangeSec,
  testIDPrefix,
}) => {
  const typography = useScaledTVTypography();
  const step = (delta: number) => {
    const clamped = Math.min(maxSec, Math.max(0, valueSec + delta));
    onChangeSec(clamped);
  };

  return (
    <View style={styles.timeCard}>
      <View style={styles.timeHeaderRow}>
        <Text
          style={{
            fontSize: typography.callout,
            color: HillsTheme.textSecondary,
            fontWeight: "600",
          }}
        >
          {label}
        </Text>
        <Text
          style={{
            fontSize: typography.body,
            color: HillsTheme.textPrimary,
            fontWeight: "700",
          }}
          testID={`${testIDPrefix}-value`}
        >
          {formatSkipClock(valueSec)}
        </Text>
      </View>

      <View style={styles.stepperRow}>
        <TVSkipPillButton
          label='-5s'
          onPress={() => step(-5)}
          testID={`${testIDPrefix}-minus-5`}
        />
        <TVSkipPillButton
          label='-1s'
          onPress={() => step(-1)}
          testID={`${testIDPrefix}-minus-1`}
        />
        <TVSkipPillButton
          label='+1s'
          onPress={() => step(1)}
          testID={`${testIDPrefix}-plus-1`}
        />
        <TVSkipPillButton
          label='+5s'
          onPress={() => step(5)}
          testID={`${testIDPrefix}-plus-5`}
        />
        <TVSkipPillButton
          label={setFromPositionLabel}
          disabled={!canSetFromPosition}
          onPress={onSetFromPosition}
          testID={`${testIDPrefix}-set-current`}
        />
      </View>
    </View>
  );
};

export const TVSkipIntroOutroOverlay: React.FC<
  TVSkipIntroOutroOverlayProps
> = ({ item, currentTimeSec, durationSec, onClose }) => {
  const { t } = useTranslation();
  const typography = useScaledTVTypography();
  const insets = useSafeAreaInsets();
  const { config, updateConfig, resetConfig } = useSkipIntroOutroConfig(item);

  useTVBackPress(() => {
    onClose();
    return true;
  }, [onClose]);

  const clampedCurrent = Math.max(0, Math.round(currentTimeSec));
  const remainingSec =
    durationSec > 0 ? Math.max(0, Math.round(durationSec - currentTimeSec)) : 0;
  const invalidIntroRange = config.skipIntro && !isIntroRangeValid(config);
  const canReset =
    config.skipIntro ||
    config.skipOutro ||
    config.skipMode === "auto" ||
    config.introStartSec > 0 ||
    config.introEndSec > 0 ||
    config.outroDurationSec > 0;

  const setMode = (skipMode: ManualSkipMode) => updateConfig({ skipMode });

  return (
    <View style={styles.backdrop} testID='tv-skip-intro-outro-overlay'>
      <TVFocusGuideView
        autoFocus
        trapFocusUp
        trapFocusDown
        trapFocusLeft
        trapFocusRight
        style={[
          styles.panel,
          {
            paddingTop: Math.max(insets.top, scaleSize(32)),
            paddingBottom: Math.max(insets.bottom, scaleSize(32)),
            paddingRight: Math.max(insets.right, scaleSize(36)),
          },
        ]}
      >
        <View style={styles.headerRow}>
          <Text
            style={{
              flex: 1,
              fontSize: typography.heading,
              fontWeight: "700",
              color: HillsTheme.textPrimary,
            }}
            numberOfLines={1}
          >
            {t("player.skip_intro_outro.title")}
          </Text>
          <Pressable
            onPress={onClose}
            accessibilityRole='button'
            accessibilityLabel={t("common.close")}
            testID='tv-skip-intro-outro-close'
            style={({ focused }) => [
              styles.closeButton,
              focused && styles.closeButtonFocused,
            ]}
          >
            {({ focused }) => (
              <Ionicons
                name='close'
                size={scaleSize(24)}
                color={
                  focused ? HillsTheme.accentForeground : HillsTheme.textPrimary
                }
              />
            )}
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.toggleRow}>
            <Text
              style={{
                flex: 1,
                fontSize: typography.body,
                fontWeight: "600",
                color: HillsTheme.textPrimary,
              }}
            >
              {t("player.skip_intro_outro.skip_intro")}
            </Text>
            <TVSkipPillButton
              label={
                config.skipIntro
                  ? t("player.skip_intro_outro.status_on")
                  : t("player.sleep_timer_off")
              }
              selected={config.skipIntro}
              hasTVPreferredFocus
              onPress={() => updateConfig({ skipIntro: !config.skipIntro })}
              testID='tv-skip-intro-toggle'
            />
          </View>

          {config.skipIntro && (
            <>
              <TVSkipTimeStepper
                label={t("player.skip_intro_outro.intro_start")}
                valueSec={config.introStartSec}
                maxSec={SKIP_INTRO_MAX_SECONDS}
                setFromPositionLabel={t(
                  "player.skip_intro_outro.set_intro_start",
                )}
                canSetFromPosition={currentTimeSec >= 0}
                onSetFromPosition={() =>
                  updateConfig({
                    introStartSec: Math.min(
                      SKIP_INTRO_MAX_SECONDS,
                      clampedCurrent,
                    ),
                  })
                }
                onChangeSec={(nextSec) =>
                  updateConfig({ introStartSec: nextSec })
                }
                testIDPrefix='tv-skip-intro-start'
              />

              <TVSkipTimeStepper
                label={t("player.skip_intro_outro.intro_end")}
                valueSec={config.introEndSec}
                maxSec={SKIP_INTRO_MAX_SECONDS}
                setFromPositionLabel={t(
                  "player.skip_intro_outro.set_intro_end",
                )}
                canSetFromPosition={currentTimeSec >= 0}
                onSetFromPosition={() =>
                  updateConfig({
                    introEndSec: Math.min(
                      SKIP_INTRO_MAX_SECONDS,
                      clampedCurrent,
                    ),
                  })
                }
                onChangeSec={(nextSec) =>
                  updateConfig({ introEndSec: nextSec })
                }
                testIDPrefix='tv-skip-intro-end'
              />

              {invalidIntroRange && (
                <Text
                  style={{
                    fontSize: typography.callout,
                    color: "#F87171",
                  }}
                  testID='tv-skip-intro-invalid'
                >
                  {t("player.skip_intro_outro.invalid_range")}
                </Text>
              )}
            </>
          )}

          <View style={styles.toggleRow}>
            <Text
              style={{
                flex: 1,
                fontSize: typography.body,
                fontWeight: "600",
                color: HillsTheme.textPrimary,
              }}
            >
              {t("player.skip_intro_outro.skip_outro")}
            </Text>
            <TVSkipPillButton
              label={
                config.skipOutro
                  ? t("player.skip_intro_outro.status_on")
                  : t("player.sleep_timer_off")
              }
              selected={config.skipOutro}
              onPress={() => updateConfig({ skipOutro: !config.skipOutro })}
              testID='tv-skip-outro-toggle'
            />
          </View>

          {config.skipOutro && (
            <TVSkipTimeStepper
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
              onChangeSec={(nextSec) =>
                updateConfig({ outroDurationSec: nextSec })
              }
              testIDPrefix='tv-skip-outro-duration'
            />
          )}

          <View style={styles.timeCard}>
            <Text
              style={{
                fontSize: typography.callout,
                color: HillsTheme.textSecondary,
                fontWeight: "600",
              }}
            >
              {t("player.skip_intro_outro.skip_mode")}
            </Text>
            <View style={styles.stepperRow}>
              <TVSkipPillButton
                label={t("player.skip_intro_outro.mode_button")}
                selected={config.skipMode === "ask"}
                onPress={() => setMode("ask")}
                testID='tv-skip-mode-ask'
              />
              <TVSkipPillButton
                label={t("player.skip_intro_outro.mode_auto")}
                selected={config.skipMode === "auto"}
                onPress={() => setMode("auto")}
                testID='tv-skip-mode-auto'
              />
            </View>
          </View>

          {canReset && (
            <TVSkipPillButton
              label={t("library.filters.reset")}
              onPress={resetConfig}
              testID='tv-skip-intro-outro-reset'
            />
          )}
        </ScrollView>
      </TVFocusGuideView>
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.62)",
    alignItems: "flex-end",
    zIndex: 40,
  },
  panel: {
    width: scaleSize(680),
    height: "100%",
    backgroundColor: "rgba(18, 19, 23, 0.96)",
    borderTopLeftRadius: scaleSize(24),
    borderBottomLeftRadius: scaleSize(24),
    borderLeftWidth: 1,
    borderColor: HillsTheme.border,
    paddingLeft: scaleSize(36),
    gap: scaleSize(20),
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: scaleSize(16),
  },
  closeButton: {
    width: scaleSize(48),
    height: scaleSize(48),
    borderRadius: scaleSize(24),
    backgroundColor: HillsTheme.surface,
    borderWidth: 1,
    borderColor: HillsTheme.border,
    alignItems: "center",
    justifyContent: "center",
  },
  closeButtonFocused: {
    backgroundColor: HillsTheme.accentSolid,
    borderColor: HillsTheme.accentSolid,
  },
  scrollContent: {
    gap: scaleSize(16),
    paddingBottom: scaleSize(36),
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: HillsTheme.surface,
    borderWidth: 1,
    borderColor: HillsTheme.border,
    borderRadius: scaleSize(16),
    paddingHorizontal: scaleSize(20),
    paddingVertical: scaleSize(16),
    gap: scaleSize(16),
  },
  timeCard: {
    backgroundColor: HillsTheme.surface,
    borderWidth: 1,
    borderColor: HillsTheme.border,
    borderRadius: scaleSize(16),
    padding: scaleSize(20),
    gap: scaleSize(14),
  },
  timeHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stepperRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: scaleSize(10),
  },
  pillButton: {
    paddingHorizontal: scaleSize(18),
    paddingVertical: scaleSize(12),
    borderRadius: scaleSize(12),
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: 1,
    borderColor: HillsTheme.border,
  },
  pillButtonSelected: {
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    borderColor: "rgba(255, 255, 255, 0.55)",
  },
  pillButtonFocused: {
    backgroundColor: HillsTheme.accentSolid,
    borderColor: HillsTheme.accentSolid,
  },
  pillButtonDisabled: {
    opacity: 0.4,
  },
});
