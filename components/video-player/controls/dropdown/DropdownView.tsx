import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { Slider } from "react-native-awesome-slider";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSharedValue } from "react-native-reanimated";
import { Text } from "@/components/common/Text";
import { Stepper } from "@/components/inputs/Stepper";
import { SLEEP_TIMER_PRESETS } from "@/hooks/useSleepTimer";
import { useSettings } from "@/utils/atoms/settings";
import { ICON_SIZES, PLAYER_PILL, PLAYER_THEME } from "../constants";
import {
  type PlayerPopoverItem,
  PlayerPopoverMenu,
} from "../PlayerPopoverMenu";

const SUBTITLE_SCALE_MIN = 0.1;
const SUBTITLE_SCALE_MAX = 3;
const SUBTITLE_SCALE_STEPS = 29;
const SUBTITLE_SCALE_TIMEOUT_MS = 5000;

const SubtitleScaleControl = ({
  onClose,
  onInteraction,
}: {
  onClose?: () => void;
  onInteraction?: () => void;
}) => {
  const { t } = useTranslation();
  const { settings, updateSettings, pluginSettings } = useSettings();
  const progress = useSharedValue(settings.subtitleSize);
  const minimumValue = useSharedValue(SUBTITLE_SCALE_MIN);
  const maximumValue = useSharedValue(SUBTITLE_SCALE_MAX);
  const disabled = pluginSettings?.subtitleSize?.locked === true;

  useEffect(() => {
    progress.value = settings.subtitleSize;
  }, [progress, settings.subtitleSize]);

  const updateSubtitleScale = useCallback(
    (value: number) => {
      const subtitleSize = Math.round(value * 10) / 10;
      progress.value = subtitleSize;
      updateSettings({ subtitleSize });
      onInteraction?.();
    },
    [onInteraction, progress, updateSettings],
  );

  return (
    <View className='px-6 pt-4 pb-6'>
      <View className='flex-row items-center justify-between mb-6'>
        <Text className='text-xl font-bold'>
          {t("player.menu.subtitle_scale")}
        </Text>
        <View className='flex-row items-center gap-3'>
          {Platform.OS === "android" && (
            <Text className='text-base text-neutral-300'>
              {settings.subtitleSize.toFixed(1)}×
            </Text>
          )}
          {!disabled && Math.abs(settings.subtitleSize - 1) > 0.05 && (
            <TouchableOpacity
              onPress={() => updateSubtitleScale(1.0)}
              style={styles.resetChip}
              accessibilityLabel={t("library.filters.reset")}
            >
              <Text style={styles.resetChipText}>1.0×</Text>
            </TouchableOpacity>
          )}
          {onClose && (
            <TouchableOpacity
              onPress={onClose}
              className='h-8 w-8 items-center justify-center'
              accessibilityLabel={t("common.close")}
            >
              <Ionicons name='close-circle' size={24} color='#d4d4d4' />
            </TouchableOpacity>
          )}
        </View>
      </View>
      {Platform.OS === "android" ? (
        <View
          className={`flex-row items-center${disabled ? " opacity-50" : ""}`}
        >
          <Text className='text-sm'>A</Text>
          <View
            className='flex-1 mx-4'
            accessible
            accessibilityRole='adjustable'
            accessibilityLabel={t("player.menu.subtitle_scale")}
            accessibilityState={{ disabled }}
            accessibilityValue={{
              min: SUBTITLE_SCALE_MIN,
              max: SUBTITLE_SCALE_MAX,
              now: settings.subtitleSize,
              text: `${settings.subtitleSize.toFixed(1)}×`,
            }}
            accessibilityActions={[
              { name: "decrement" },
              { name: "increment" },
            ]}
            onAccessibilityAction={({ nativeEvent }) => {
              if (disabled) return;
              updateSubtitleScale(
                nativeEvent.actionName === "increment"
                  ? Math.min(SUBTITLE_SCALE_MAX, settings.subtitleSize + 0.1)
                  : Math.max(SUBTITLE_SCALE_MIN, settings.subtitleSize - 0.1),
              );
            }}
          >
            <Slider
              progress={progress}
              minimumValue={minimumValue}
              maximumValue={maximumValue}
              steps={SUBTITLE_SCALE_STEPS}
              forceSnapToStep
              disable={disabled}
              sliderHeight={6}
              thumbWidth={24}
              renderBubble={() => null}
              renderMark={() => null}
              onSlidingStart={onInteraction}
              onValueChange={updateSubtitleScale}
              containerStyle={{ borderRadius: 100 }}
              theme={{
                minimumTrackTintColor: "#fff",
                maximumTrackTintColor: "rgba(255,255,255,0.2)",
                disableMinTrackTintColor: "rgba(255,255,255,0.35)",
              }}
            />
          </View>
          <Text className='text-xl'>A</Text>
        </View>
      ) : (
        <View className='items-center'>
          <Stepper
            value={settings.subtitleSize}
            disabled={disabled}
            step={0.1}
            min={SUBTITLE_SCALE_MIN}
            max={SUBTITLE_SCALE_MAX}
            appendValue='×'
            formatValue={(value) => value.toFixed(1)}
            onUpdate={updateSubtitleScale}
          />
        </View>
      )}
    </View>
  );
};

export const AndroidSubtitleScaleOverlay = ({
  visible,
  onClose,
  onBackgroundPress,
}: {
  visible: boolean;
  onClose: () => void;
  onBackgroundPress: () => void;
}) => {
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const resetTimeout = useCallback(() => {
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(onClose, SUBTITLE_SCALE_TIMEOUT_MS);
  }, [onClose]);

  useEffect(() => {
    if (visible) resetTimeout();
    return () => clearTimeout(timeoutRef.current);
  }, [resetTimeout, visible]);

  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      visible={visible}
      animationType='fade'
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.subtitleScaleModal}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onBackgroundPress}
        />
        <View style={styles.subtitleScaleOverlay}>
          <SubtitleScaleControl
            onClose={onClose}
            onInteraction={resetTimeout}
          />
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
};

interface DropdownViewProps {
  showTechnicalInfo?: boolean;
  onToggleTechnicalInfo?: () => void;
  onOpenSkipIntroOutro?: () => void;
  skipIntroOutroBadge?: string;
  sleepTimerMinutes?: number | null;
  onSetSleepTimer?: (minutes: number) => void;
  onCancelSleepTimer?: () => void;
  onStartPictureInPicture?: () => Promise<void>;
  onOpenCast?: () => void;
  castConnected?: boolean;
  castConnecting?: boolean;
  castDeviceName?: string | null;
  onMenuOpenChange?: (open: boolean) => void;
}

const DropdownView = ({
  showTechnicalInfo = false,
  onToggleTechnicalInfo,
  onOpenSkipIntroOutro,
  skipIntroOutroBadge,
  sleepTimerMinutes = null,
  onSetSleepTimer,
  onCancelSleepTimer,
  onStartPictureInPicture,
  onOpenCast,
  castConnected = false,
  castConnecting = false,
  castDeviceName = null,
  onMenuOpenChange,
}: DropdownViewProps) => {
  const { t } = useTranslation();

  // Match NativePlayer MoreMenu: secondary actions not already on the player chrome.
  const popoverItems = useMemo<PlayerPopoverItem[]>(() => {
    const items: PlayerPopoverItem[] = [];

    if (onSetSleepTimer && onCancelSleepTimer) {
      const timerItems: PlayerPopoverItem[] = SLEEP_TIMER_PRESETS.map(
        (minutes) => ({
          type: "action" as const,
          id: `sleep-timer-${minutes}`,
          label: `${minutes} min`,
          selected: sleepTimerMinutes === minutes,
          onPress: () => onSetSleepTimer(minutes),
        }),
      );
      if (sleepTimerMinutes !== null) {
        timerItems.unshift(
          {
            type: "action",
            id: "sleep-timer-off",
            label: t("player.sleep_timer_off"),
            onPress: onCancelSleepTimer,
          },
          { type: "divider", id: "sleep-timer-off-divider" },
        );
      }
      items.push({
        type: "submenu",
        id: "sleep-timer",
        label: t("player.sleep_timer"),
        value:
          sleepTimerMinutes !== null ? `${sleepTimerMinutes} min` : undefined,
        icon: sleepTimerMinutes !== null ? "moon" : "moon-outline",
        items: timerItems,
      });
    }

    if (onOpenSkipIntroOutro) {
      if (items.length > 0) {
        items.push({ type: "divider", id: "skip-intro-outro-divider" });
      }
      items.push({
        type: "action",
        id: "skip-intro-outro",
        label: t("player.skip_intro_outro.title"),
        value: skipIntroOutroBadge,
        icon: "play-skip-forward-outline",
        onPress: onOpenSkipIntroOutro,
      });
    }

    if (onOpenCast) {
      const castStatusValue = castConnected
        ? (castDeviceName ?? t("accessibility.cast_connected"))
        : castConnecting
          ? t("cast.output.connecting")
          : undefined;
      if (items.length > 0) {
        items.push({ type: "divider", id: "cast-divider" });
      }
      items.push({
        type: "action",
        id: "cast",
        label: t("cast.output.title"),
        value: castStatusValue,
        icon: castConnected ? "tv" : "tv-outline",
        selected: castConnected,
        onPress: onOpenCast,
      });
    }

    if (onStartPictureInPicture) {
      if (items.length > 0) {
        items.push({ type: "divider", id: "display-divider" });
      }
      items.push({
        type: "action",
        id: "pip",
        label: t("player.picture_in_picture"),
        icon: "browsers-outline",
        onPress: () => {
          void onStartPictureInPicture();
        },
      });
    }

    if (onToggleTechnicalInfo) {
      if (items.length > 0) {
        items.push({ type: "divider", id: "info-divider" });
      }
      items.push({
        type: "action",
        id: "technical-info",
        label: showTechnicalInfo
          ? t("player.menu.hide_technical_info")
          : t("player.menu.show_technical_info"),
        icon: "information-circle-outline",
        selected: showTechnicalInfo,
        onPress: onToggleTechnicalInfo,
      });
    }

    return items;
  }, [
    t,
    sleepTimerMinutes,
    onSetSleepTimer,
    onCancelSleepTimer,
    onOpenSkipIntroOutro,
    skipIntroOutroBadge,
    showTechnicalInfo,
    onToggleTechnicalInfo,
    onStartPictureInPicture,
    onOpenCast,
    castConnected,
    castConnecting,
    castDeviceName,
  ]);

  // Memoize the trigger to prevent re-renders
  const trigger = useMemo(
    () => (
      <View
        style={{
          width: PLAYER_PILL.BUTTON_SIZE,
          height: PLAYER_PILL.BUTTON_SIZE,
          borderRadius: PLAYER_PILL.BUTTON_RADIUS,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons
          name='ellipsis-vertical'
          size={ICON_SIZES.HEADER}
          color={PLAYER_THEME.TEXT_PRIMARY}
        />
      </View>
    ),
    [],
  );

  // Hide on TV platforms
  if (Platform.isTV) return null;

  return (
    <PlayerPopoverMenu
      title={t("player.menu.playback_options")}
      items={popoverItems}
      trigger={trigger}
      placement='bottom-end'
      size='standard'
      accessibilityLabel={t("player.menu.playback_options")}
      onOpenChange={onMenuOpenChange}
      testID='player-more-menu'
    />
  );
};

const styles = StyleSheet.create({
  subtitleScaleModal: {
    flex: 1,
    alignItems: "center",
    paddingTop: 56,
    backgroundColor: "rgba(4, 7, 12, 0.36)",
  },
  subtitleScaleOverlay: {
    width: "56%",
    maxWidth: 460,
    minWidth: 320,
    borderRadius: 16,
    backgroundColor: PLAYER_THEME.POPOVER_SURFACE,
    borderWidth: PLAYER_PILL.BORDER_WIDTH,
    borderColor: PLAYER_THEME.BORDER,
    elevation: 14,
  },
  resetChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
  },
  resetChipText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 12,
    fontWeight: "600",
  },
});

export default DropdownView;
