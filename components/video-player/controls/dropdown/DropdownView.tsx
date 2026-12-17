import { Ionicons } from "@expo/vector-icons";
import {
  BottomSheetBackdrop,
  type BottomSheetBackdropProps,
  BottomSheetModal,
} from "@gorhom/bottom-sheet";
import type { ChapterInfo } from "@jellyfin/sdk/lib/generated-client";
import { useLocalSearchParams } from "expo-router";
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
import { PLAYBACK_SPEEDS } from "@/components/PlaybackSpeedSelector";
import useRouter from "@/hooks/useAppRouter";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import { useSettings } from "@/utils/atoms/settings";
import { playerQualityOptions } from "@/utils/bitrate";
import { formatChapterTime, sortedChapters } from "@/utils/chapters";
import { resolveRouteTrackIndexes } from "@/utils/directPlayer/routeTrackIndexes";
import { subtitleDelayQuery } from "@/utils/directPlayer/subtitleDelayParam";
import { ICON_SIZES, PLAYER_PILL, PLAYER_THEME } from "../constants";
import { usePlayerContext } from "../contexts/PlayerContext";
import { useVideoContext } from "../contexts/VideoContext";
import {
  type PlayerPopoverItem,
  PlayerPopoverMenu,
} from "../PlayerPopoverMenu";
import { PlaybackSpeedScope } from "../utils/playback-speed-settings";

const SUBTITLE_SYNC_OFFSETS = [-5, -2, -1, -0.5, -0.25, 0, 0.25, 0.5, 1, 2, 5];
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
  playbackSpeed?: number;
  setPlaybackSpeed?: (speed: number, scope: PlaybackSpeedScope) => void;
  subtitleDelay?: number;
  onSubtitleDelayChange?: (seconds: number) => void;
  showTechnicalInfo?: boolean;
  onToggleTechnicalInfo?: () => void;
  onOpenSubtitleScale?: () => void;
  onToggleOrientation?: () => void;
  isTogglingOrientation?: boolean;
  onOpenEpisodes?: () => void;
  isZoomedToFill?: boolean;
  onZoomToggle?: () => void;
  onStartPictureInPicture?: () => Promise<void>;
  onLockControls?: () => void;
  onPreviousItem?: () => void;
  onNextItem?: () => void;
  chapters?: ChapterInfo[] | null;
  currentTimeMs?: number;
  onSeekToMs?: (ms: number) => void;
  onMenuOpenChange?: (open: boolean) => void;
}

const DropdownView = ({
  playbackSpeed = 1.0,
  setPlaybackSpeed,
  subtitleDelay = 0,
  onSubtitleDelayChange,
  showTechnicalInfo = false,
  onToggleTechnicalInfo,
  onOpenSubtitleScale,
  onToggleOrientation,
  isTogglingOrientation = false,
  onOpenEpisodes,
  isZoomedToFill = false,
  onZoomToggle,
  onStartPictureInPicture,
  onLockControls,
  onPreviousItem,
  onNextItem,
  chapters,
  currentTimeMs = 0,
  onSeekToMs,
  onMenuOpenChange,
}: DropdownViewProps) => {
  const { subtitleTracks, audioTracks, getSubtitleDelay } = useVideoContext();
  const { item, mediaSource, downloadedItem } = usePlayerContext();
  const { settings, pluginSettings } = useSettings();
  const subtitleScaleModalRef = useRef<BottomSheetModal>(null);
  const router = useRouter();
  const isOffline = useOfflineMode();
  const { t } = useTranslation();

  const { subtitleIndex, audioIndex, bitrateValue, playbackPosition } =
    useLocalSearchParams<{
      itemId: string;
      audioIndex: string;
      subtitleIndex: string;
      mediaSourceId: string;
      bitrateValue: string;
      playbackPosition: string;
    }>();

  const selected = resolveRouteTrackIndexes({
    audioIndex,
    subtitleIndex,
    offline: isOffline,
    downloaded: downloadedItem?.userData,
  });

  // Use ref to track playbackPosition without causing re-renders
  const playbackPositionRef = useRef(playbackPosition);
  playbackPositionRef.current = playbackPosition;

  // Stabilize IDs to prevent unnecessary recalculations
  const itemIdRef = useRef(item.Id);
  const mediaSourceIdRef = useRef(mediaSource?.Id);
  itemIdRef.current = item.Id;
  mediaSourceIdRef.current = mediaSource?.Id;

  const changeBitrate = useCallback(
    (bitrate: string) => {
      const queryParams = new URLSearchParams({
        itemId: itemIdRef.current ?? "",
        audioIndex: audioIndex?.toString() ?? "",
        subtitleIndex: subtitleIndex?.toString() ?? "",
        mediaSourceId: mediaSourceIdRef.current ?? "",
        bitrateValue: bitrate.toString(),
        playbackPosition: playbackPositionRef.current,
        ...subtitleDelayQuery(getSubtitleDelay?.() ?? subtitleDelay),
      }).toString();
      router.replace(`player/direct-player?${queryParams}` as any);
    },
    [audioIndex, subtitleIndex, getSubtitleDelay, subtitleDelay, router],
  );

  // Create stable identifiers for tracks
  const subtitleTracksKey = useMemo(
    () => subtitleTracks?.map((t) => `${t.index}-${t.name}`).join(",") ?? "",
    [subtitleTracks],
  );

  const audioTracksKey = useMemo(
    () => audioTracks?.map((t) => `${t.index}-${t.name}`).join(",") ?? "",
    [audioTracks],
  );

  const openSubtitleScale = useCallback(() => {
    if (Platform.OS === "android") {
      onOpenSubtitleScale?.();
    } else {
      subtitleScaleModalRef.current?.present();
    }
  }, [onOpenSubtitleScale]);

  const renderSubtitleScaleBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
        pressBehavior='none'
      />
    ),
    [],
  );

  const chapterEntries = useMemo(() => sortedChapters(chapters), [chapters]);

  // Build Hills-style anchored popover items with nested submenus and all restored player actions.
  const popoverItems = useMemo<PlayerPopoverItem[]>(() => {
    const items: PlayerPopoverItem[] = [];

    if (!isOffline) {
      const qualityOptions = playerQualityOptions(
        t,
        bitrateValue,
        settings.defaultBitrate,
        item,
      );
      const activeQuality = qualityOptions.find((option) => option.selected);
      items.push({
        type: "submenu",
        id: "quality",
        label: t("player.menu.quality"),
        value: activeQuality?.label,
        icon: "options-outline",
        items: qualityOptions.map((option) => ({
          type: "action" as const,
          id: `quality-${option.value}`,
          label: option.label,
          selected: option.selected,
          onPress: () => changeBitrate(option.value),
        })),
      });
    }

    if (audioTracks && audioTracks.length > 0) {
      const activeAudio = audioTracks.find(
        (track) => selected.audioIndex === track.index,
      );
      items.push({
        type: "submenu",
        id: "audio",
        label: t("player.menu.audio"),
        value: activeAudio?.name,
        icon: "musical-notes-outline",
        items: audioTracks.map((track) => ({
          type: "action" as const,
          id: `audio-${track.index}`,
          label: track.name,
          selected: selected.audioIndex === track.index,
          onPress: () => track.setTrack(),
        })),
      });
    }

    if (subtitleTracks && subtitleTracks.length > 0) {
      const activeSub = subtitleTracks.find(
        (sub) => selected.subtitleIndex === sub.index,
      );
      items.push({
        type: "submenu",
        id: "subtitles",
        label: t("player.menu.subtitles"),
        value: activeSub?.name,
        icon: "text-outline",
        items: subtitleTracks.map((sub) => ({
          type: "action" as const,
          id: `subtitle-${sub.index}`,
          label: sub.name,
          selected: selected.subtitleIndex === sub.index,
          onPress: () => sub.setTrack(),
        })),
      });
    }

    items.push({
      type: "action",
      id: "subtitle-scale",
      label: t("player.menu.subtitle_scale"),
      value: `${settings.subtitleSize.toFixed(1)}×`,
      icon: "resize-outline",
      disabled: pluginSettings?.subtitleSize?.locked,
      onPress: openSubtitleScale,
    });

    if (onSubtitleDelayChange) {
      items.push({
        type: "submenu",
        id: "subtitle-sync",
        label: t("player.subtitle_sync"),
        value: `${subtitleDelay > 0 ? "+" : ""}${subtitleDelay} s`,
        icon: "time-outline",
        items: SUBTITLE_SYNC_OFFSETS.map((seconds) => ({
          type: "action" as const,
          id: `subtitle-delay-${seconds}`,
          label: `${seconds > 0 ? "+" : ""}${seconds} s`,
          selected: subtitleDelay === seconds,
          onPress: () => onSubtitleDelayChange(seconds),
        })),
      });
    }

    if (setPlaybackSpeed) {
      const speedText =
        Number.isInteger(playbackSpeed) ||
        Math.abs((playbackSpeed * 10) % 1) < 0.001
          ? `${playbackSpeed.toFixed(1)}×`
          : `${playbackSpeed}×`;
      items.push({
        type: "submenu",
        id: "speed",
        label: t("player.menu.speed"),
        value: speedText,
        icon: "speedometer-outline",
        items: PLAYBACK_SPEEDS.map((speed) => ({
          type: "action" as const,
          id: `speed-${speed.value}`,
          label: speed.label,
          selected: playbackSpeed === speed.value,
          onPress: () => setPlaybackSpeed(speed.value, PlaybackSpeedScope.All),
        })),
      });
    }

    const displayActions: PlayerPopoverItem[] = [];
    if (onZoomToggle) {
      displayActions.push({
        type: "action",
        id: "zoom-to-fill",
        label: t("player.zoom_to_fill"),
        icon: isZoomedToFill ? "contract-outline" : "expand-outline",
        selected: isZoomedToFill,
        onPress: onZoomToggle,
      });
    }
    if (onStartPictureInPicture) {
      displayActions.push({
        type: "action",
        id: "pip",
        label: t("player.picture_in_picture"),
        icon: "browsers-outline",
        onPress: () => {
          void onStartPictureInPicture();
        },
      });
    }
    if (onToggleOrientation) {
      displayActions.push({
        type: "action",
        id: "rotate-screen",
        label: t("player.rotate"),
        icon: "phone-landscape-outline",
        disabled: isTogglingOrientation,
        onPress: onToggleOrientation,
      });
    }
    if (onLockControls) {
      displayActions.push({
        type: "action",
        id: "lock-controls",
        label: t("player.lock_controls"),
        icon: "lock-closed-outline",
        onPress: onLockControls,
      });
    }
    if (displayActions.length > 0) {
      items.push({ type: "divider", id: "display-divider" }, ...displayActions);
    }

    const navActions: PlayerPopoverItem[] = [];
    if (onOpenEpisodes) {
      navActions.push({
        type: "action",
        id: "episodes",
        label: t("common.episodes"),
        icon: "list-outline",
        onPress: onOpenEpisodes,
      });
    }
    if (onPreviousItem) {
      navActions.push({
        type: "action",
        id: "previous-item",
        label: t("player.previous_episode", { defaultValue: "Previous" }),
        icon: "play-skip-back-outline",
        onPress: onPreviousItem,
      });
    }
    if (onNextItem) {
      navActions.push({
        type: "action",
        id: "next-item",
        label: t("player.next_episode"),
        icon: "play-skip-forward-outline",
        onPress: onNextItem,
      });
    }
    if (chapterEntries.length > 0 && onSeekToMs) {
      let activeChapterIdx = -1;
      for (let i = 0; i < chapterEntries.length; i++) {
        if (currentTimeMs >= chapterEntries[i].positionMs) {
          activeChapterIdx = i;
        } else {
          break;
        }
      }
      navActions.push({
        type: "submenu",
        id: "chapters",
        label: t("chapters.title"),
        value: `${chapterEntries.length}`,
        icon: "bookmarks-outline",
        items: chapterEntries.map((entry, idx) => ({
          type: "action" as const,
          id: `chapter-${entry.positionMs}-${idx}`,
          label:
            entry.chapter.Name ||
            t("chapters.chapter_number", { number: idx + 1 }),
          value: formatChapterTime(entry.positionMs),
          selected: idx === activeChapterIdx,
          onPress: () => onSeekToMs(entry.positionMs),
        })),
      });
    }
    if (navActions.length > 0) {
      items.push({ type: "divider", id: "nav-divider" }, ...navActions);
    }

    if (onToggleTechnicalInfo) {
      items.push(
        { type: "divider", id: "info-divider" },
        {
          type: "action",
          id: "technical-info",
          label: showTechnicalInfo
            ? t("player.menu.hide_technical_info")
            : t("player.menu.show_technical_info"),
          icon: "information-circle-outline",
          selected: showTechnicalInfo,
          onPress: onToggleTechnicalInfo,
        },
      );
    }

    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    t,
    isOffline,
    bitrateValue,
    settings.defaultBitrate,
    changeBitrate,
    subtitleTracksKey,
    audioTracksKey,
    selected.subtitleIndex,
    selected.audioIndex,
    settings.subtitleSize,
    pluginSettings?.subtitleSize?.locked,
    openSubtitleScale,
    playbackSpeed,
    setPlaybackSpeed,
    subtitleDelay,
    onSubtitleDelayChange,
    showTechnicalInfo,
    onToggleTechnicalInfo,
    onToggleOrientation,
    isTogglingOrientation,
    onOpenEpisodes,
    isZoomedToFill,
    onZoomToggle,
    onStartPictureInPicture,
    onLockControls,
    onPreviousItem,
    onNextItem,
    chapterEntries,
    currentTimeMs,
    onSeekToMs,
    // Note: subtitleTracks and audioTracks are intentionally excluded
    // because we use subtitleTracksKey and audioTracksKey for stability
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
    <>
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
      {Platform.OS !== "android" && (
        <BottomSheetModal
          ref={subtitleScaleModalRef}
          enableDynamicSizing
          enablePanDownToClose
          stackBehavior='push'
          backdropComponent={renderSubtitleScaleBackdrop}
          backgroundStyle={{ backgroundColor: "#171717" }}
          handleIndicatorStyle={{ backgroundColor: "white" }}
        >
          <SubtitleScaleControl />
        </BottomSheetModal>
      )}
    </>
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
