import { Ionicons } from "@expo/vector-icons";
import type {
  BaseItemDto,
  ChapterInfo,
} from "@jellyfin/sdk/lib/generated-client";
import { type FC, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Slider } from "react-native-awesome-slider";
import { type SharedValue } from "react-native-reanimated";
import { ChapterTicks } from "@/components/chapters/ChapterTicks";
import { Text } from "@/components/common/Text";
import { useControlsSafeAreaInsets } from "@/hooks/useControlsSafeAreaInsets";
import {
  chapterMarkers,
  chapterNameAt,
  chapterStartsMs,
  formatChapterTime,
  hasChapterMarkers,
  sortedChapters,
} from "@/utils/chapters";
import { episodeSubtitle } from "@/utils/episodeLabel";
import { formatPlayerTimestamp } from "@/utils/time";
import {
  ICON_SIZES,
  PLAYER_EDGE_INSETS,
  PLAYER_PILL,
  PLAYER_THEME,
  resolveHorizontalEdgeInset,
} from "./constants";
import { useVideoContext } from "./contexts/VideoContext";
import { type PlayerPopoverItem, PlayerPopoverMenu } from "./PlayerPopoverMenu";
import { TrackQuickPickers } from "./TrackQuickPickers";
import { TrickplayBubble } from "./TrickplayBubble";

// Chapter tick height in dp — matches the sleek Hills-style 4dp track height.
const TICK_HEIGHT = 4;

interface BottomControlsProps {
  item: BaseItemDto;
  /** Item chapters, used for the tick overlay and chapter list. */
  chapters?: ChapterInfo[] | null;
  /** Total media duration in milliseconds. */
  durationMs: number;
  showControls: boolean;
  isPlaying: boolean;
  togglePlay: () => void;
  previousItem?: BaseItemDto | null;
  goToPreviousItem?: () => void;
  nextItem?: BaseItemDto | null;
  goToNextItem?: (options: { isAutoPlay?: boolean }) => void;
  switchOnEpisodeMode?: () => void;
  isSliding: boolean;
  showRemoteBubble: boolean;
  currentTime: number;
  remainingTime: number;
  handleControlsInteraction: () => void;

  // Slider props
  min: SharedValue<number>;
  max: SharedValue<number>;
  effectiveProgress: SharedValue<number>;
  cacheProgress: SharedValue<number>;
  handleSliderStart: () => void;
  handleSliderComplete: (value: number) => void;
  handleSliderChange: (value: number) => void;
  handleTouchStart: () => void;
  handleTouchEnd: () => void;
  /** Programmatic seek (chapter list, hotkeys) — bypasses slide gesture state. */
  seekTo: (value: number) => void;

  // Trickplay props
  trickPlayUrl: {
    x: number;
    y: number;
    url: string;
  } | null;
  trickplayInfo: {
    aspectRatio?: number;
    data: {
      TileWidth?: number;
      TileHeight?: number;
    };
  } | null;
  time: {
    hours: number;
    minutes: number;
    seconds: number;
  };
  subtitleDelay?: number;
  onSubtitleDelayChange?: (seconds: number) => void;
  onOpenSubtitleScale?: () => void;
  onOpenSubtitleSearch?: () => void;
  audioDelay?: number;
  onAudioDelayChange?: (seconds: number) => void;
  volumeBoostPercent?: number;
  onVolumeBoostChange?: (percent: number) => void;
  dialogueBoostEnabled?: boolean;
  onToggleDialogueBoost?: () => void;
  monoAudioEnabled?: boolean;
  onToggleMonoAudio?: () => void;
  sleepTimerRemainingMinutes?: number | null;
}

export const BottomControls: FC<BottomControlsProps> = ({
  item,
  chapters,
  durationMs,
  showControls,
  isPlaying,
  togglePlay,
  previousItem,
  goToPreviousItem,
  nextItem,
  goToNextItem,
  switchOnEpisodeMode,
  isSliding,
  showRemoteBubble,
  currentTime,
  remainingTime,
  handleControlsInteraction,
  min,
  max,
  effectiveProgress,
  cacheProgress,
  handleSliderStart,
  handleSliderComplete,
  handleSliderChange,
  handleTouchStart,
  handleTouchEnd,
  seekTo,
  trickPlayUrl,
  trickplayInfo,
  time,
  subtitleDelay,
  onSubtitleDelayChange,
  onOpenSubtitleScale,
  onOpenSubtitleSearch,
  audioDelay,
  onAudioDelayChange,
  volumeBoostPercent,
  onVolumeBoostChange,
  dialogueBoostEnabled,
  onToggleDialogueBoost,
  monoAudioEnabled,
  onToggleMonoAudio,
  sleepTimerRemainingMinutes = null,
}) => {
  const { t } = useTranslation();
  const insets = useControlsSafeAreaInsets();
  const { audioTracks, subtitleTracks } = useVideoContext();

  const chapterMarkerList = useMemo(
    () => chapterMarkers(chapters, durationMs),
    [chapters, durationMs],
  );
  const hasChapters = useMemo(
    () => hasChapterMarkers(chapters, durationMs),
    [chapters, durationMs],
  );
  const chapterEntries = useMemo(() => sortedChapters(chapters), [chapters]);
  const chapterStarts = useMemo(() => chapterStartsMs(chapters), [chapters]);
  const activeChapterIndex = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < chapterStarts.length; i++) {
      if (currentTime >= chapterStarts[i]) idx = i;
      else break;
    }
    return idx;
  }, [chapterStarts, currentTime]);

  const chapterPopoverItems = useMemo<PlayerPopoverItem[]>(
    () =>
      chapterEntries.map((entry, index) => ({
        type: "action" as const,
        id: `chapter-${entry.positionMs}-${index}`,
        label:
          entry.chapter.Name ||
          t("chapters.chapter_number", { number: index + 1 }),
        value: formatChapterTime(entry.positionMs),
        selected: index === activeChapterIndex,
        onPress: () => seekTo(entry.positionMs),
      })),
    [chapterEntries, activeChapterIndex, seekTo, t],
  );

  // Current chapter name for the always-visible header label (live playback).
  const currentChapterName = useMemo(
    () => (hasChapters ? chapterNameAt(currentTime, chapters) : null),
    [hasChapters, currentTime, chapters],
  );

  // Chapter name at the scrubbed position for the trickplay bubble. `time` is
  // an {h,m,s} object derived from the slider's dragged value — convert back
  // to ms for the lookup. Only useful while actively scrubbing.
  const scrubChapterName = useMemo(() => {
    if (!hasChapters) return null;
    const scrubMs =
      (time.hours * 3600 + time.minutes * 60 + time.seconds) * 1000;
    return chapterNameAt(scrubMs, chapters);
  }, [hasChapters, time.hours, time.minutes, time.seconds, chapters]);

  const totalMs =
    typeof durationMs === "number" && durationMs > 0
      ? durationMs
      : currentTime + Math.max(0, remainingTime);
  const edgeLeft = resolveHorizontalEdgeInset(insets.left);
  const edgeRight = resolveHorizontalEdgeInset(insets.right);
  const canGoPrevious = Boolean(previousItem && goToPreviousItem);
  const canGoNext = Boolean(nextItem && goToNextItem);
  const showEpisodesButton =
    item?.Type === "Episode" && Boolean(switchOnEpisodeMode);
  const hasAudioPicker =
    (audioTracks?.length ?? 0) > 0 ||
    Boolean(onAudioDelayChange) ||
    Boolean(onVolumeBoostChange);
  const hasSubtitlePicker =
    (subtitleTracks?.length ?? 0) > 0 || Boolean(onOpenSubtitleSearch);
  const hasRightActions =
    hasChapters || hasAudioPicker || hasSubtitlePicker || showEpisodesButton;

  const hasEpisodeNumbers =
    item?.Type === "Episode" &&
    typeof item.ParentIndexNumber === "number" &&
    typeof item.IndexNumber === "number";
  const titleText = hasEpisodeNumbers
    ? `S${item.ParentIndexNumber}:E${item.IndexNumber}: ${item?.Name ?? ""}`
    : (item?.Name ?? "");

  return (
    <View
      style={{
        paddingLeft: edgeLeft,
        paddingRight: edgeRight,
        paddingBottom: Math.max(insets.bottom, PLAYER_EDGE_INSETS.BOTTOM_MIN),
        paddingTop: 8,
      }}
      className={"flex flex-col"}
      pointerEvents={showControls ? "auto" : "none"}
      onTouchStart={handleControlsInteraction}
    >
      <View
        style={styles.headerRow}
        pointerEvents={showControls ? "box-none" : "none"}
      >
        <View style={styles.titleBlock}>
          <View style={styles.titleLine}>
            <Text
              className='font-semibold text-[15px] text-white shrink'
              numberOfLines={1}
            >
              {titleText}
            </Text>
            {item?.Type === "Episode" && !hasEpisodeNumbers && (
              <Text
                className='text-[12px] text-white/65 ml-2 shrink-0'
                numberOfLines={1}
              >
                {episodeSubtitle(t, item)}
              </Text>
            )}
            {currentChapterName ? (
              <Text
                className='text-[11px] text-white/60 ml-2 shrink'
                numberOfLines={1}
              >
                · {currentChapterName}
              </Text>
            ) : null}
          </View>
        </View>
        {sleepTimerRemainingMinutes !== null && (
          <View style={styles.sleepBadge} testID='bottom-sleep-badge'>
            <Ionicons
              name='moon'
              size={11}
              color={PLAYER_THEME.TEXT_SECONDARY}
            />
            <Text style={styles.sleepBadgeText}>
              {sleepTimerRemainingMinutes}m
            </Text>
          </View>
        )}
      </View>

      <View
        style={styles.progressRow}
        pointerEvents={showControls ? "box-none" : "none"}
      >
        <Text
          style={[styles.timeText, styles.elapsedText]}
          testID='elapsed-time'
        >
          {formatPlayerTimestamp(currentTime, "ms")}
        </Text>
        <View
          style={styles.scrubberWrap}
          pointerEvents={showControls ? "box-none" : "none"}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <Slider
            theme={{
              maximumTrackTintColor: PLAYER_THEME.TRACK_BG,
              minimumTrackTintColor: PLAYER_THEME.TRACK_FILL,
              cacheTrackTintColor: PLAYER_THEME.TRACK_CACHE,
              bubbleBackgroundColor: "#fff",
              bubbleTextColor: "#666",
              heartbeatColor: "#999",
            }}
            renderThumb={() => (
              <View style={[styles.thumb, isSliding && styles.thumbActive]} />
            )}
            cache={cacheProgress}
            onSlidingStart={handleSliderStart}
            onSlidingComplete={handleSliderComplete}
            onValueChange={handleSliderChange}
            containerStyle={{
              borderRadius: 100,
            }}
            renderBubble={() =>
              (isSliding || showRemoteBubble) && (
                <TrickplayBubble
                  trickPlayUrl={trickPlayUrl}
                  trickplayInfo={trickplayInfo}
                  time={time}
                  chapterName={scrubChapterName}
                />
              )
            }
            sliderHeight={4}
            thumbWidth={12}
            progress={effectiveProgress}
            minimumValue={min}
            maximumValue={max}
          />
          <ChapterTicks markers={chapterMarkerList} height={TICK_HEIGHT} />
        </View>
        <Text
          style={[styles.timeText, styles.durationText]}
          testID='duration-time'
        >
          {formatPlayerTimestamp(totalMs, "ms")}
        </Text>
      </View>

      <View
        style={styles.actionRow}
        pointerEvents={showControls ? "box-none" : "none"}
      >
        <View style={styles.capsulePill} testID='bottom-left-pill'>
          <Pressable
            onPress={canGoPrevious ? goToPreviousItem : undefined}
            disabled={!canGoPrevious}
            style={({ pressed }) => [
              styles.pillButton,
              pressed && canGoPrevious && styles.actionPressed,
            ]}
            accessibilityRole='button'
            accessibilityState={{ disabled: !canGoPrevious }}
            accessibilityLabel={t("player.previous_episode", {
              defaultValue: "Previous",
            })}
          >
            <Ionicons
              name='play-skip-back'
              size={ICON_SIZES.BOTTOM - 2}
              color={
                canGoPrevious
                  ? PLAYER_THEME.TEXT_PRIMARY
                  : PLAYER_THEME.ICON_DISABLED
              }
            />
          </Pressable>
          <Pressable
            onPress={togglePlay}
            style={({ pressed }) => [
              styles.pillButton,
              pressed && styles.actionPressed,
            ]}
            accessibilityRole='button'
            accessibilityLabel={isPlaying ? "Pause" : "Play"}
          >
            <Ionicons
              name={isPlaying ? "pause" : "play"}
              size={ICON_SIZES.BOTTOM + 1}
              color={PLAYER_THEME.TEXT_PRIMARY}
            />
          </Pressable>
          <Pressable
            onPress={
              canGoNext
                ? () => goToNextItem?.({ isAutoPlay: false })
                : undefined
            }
            disabled={!canGoNext}
            style={({ pressed }) => [
              styles.pillButton,
              pressed && canGoNext && styles.actionPressed,
            ]}
            accessibilityRole='button'
            accessibilityState={{ disabled: !canGoNext }}
            accessibilityLabel={t("player.next_episode")}
          >
            <Ionicons
              name='play-skip-forward'
              size={ICON_SIZES.BOTTOM - 2}
              color={
                canGoNext
                  ? PLAYER_THEME.TEXT_PRIMARY
                  : PLAYER_THEME.ICON_DISABLED
              }
            />
          </Pressable>
        </View>

        {hasRightActions && (
          <View style={styles.capsulePill} testID='bottom-right-pill'>
            {hasChapters && (
              <PlayerPopoverMenu
                title={t("chapters.title")}
                items={chapterPopoverItems}
                placement='top-end'
                size='standard'
                accessibilityLabel={t("chapters.open")}
                testID='chapters-quick-picker'
                trigger={
                  <View style={styles.pillButton}>
                    <Ionicons
                      name='bookmarks-outline'
                      size={ICON_SIZES.BOTTOM - 1}
                      color={PLAYER_THEME.TEXT_PRIMARY}
                    />
                  </View>
                }
              />
            )}
            <TrackQuickPickers
              subtitleDelay={subtitleDelay}
              onSubtitleDelayChange={onSubtitleDelayChange}
              onOpenSubtitleScale={onOpenSubtitleScale}
              onOpenSubtitleSearch={onOpenSubtitleSearch}
              audioDelay={audioDelay}
              onAudioDelayChange={onAudioDelayChange}
              volumeBoostPercent={volumeBoostPercent}
              onVolumeBoostChange={onVolumeBoostChange}
              dialogueBoostEnabled={dialogueBoostEnabled}
              onToggleDialogueBoost={onToggleDialogueBoost}
              monoAudioEnabled={monoAudioEnabled}
              onToggleMonoAudio={onToggleMonoAudio}
            />
            {showEpisodesButton && (
              <Pressable
                onPress={switchOnEpisodeMode}
                style={({ pressed }) => [
                  styles.pillButton,
                  pressed && styles.actionPressed,
                ]}
                accessibilityRole='button'
                accessibilityLabel={t("common.episodes")}
              >
                <Ionicons
                  name='list'
                  size={ICON_SIZES.BOTTOM}
                  color={PLAYER_THEME.TEXT_PRIMARY}
                />
              </Pressable>
            )}
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  titleLine: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  sleepBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginLeft: 8,
  },
  sleepBadgeText: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  timeText: {
    fontSize: 12,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    minWidth: 42,
  },
  elapsedText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    textAlign: "left",
  },
  durationText: {
    color: "rgba(245, 247, 250, 0.85)",
    textAlign: "right",
  },
  scrubberWrap: {
    flex: 1,
    height: 22,
    justifyContent: "center",
    alignItems: "stretch",
    overflow: "visible",
  },
  thumb: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#FFFFFF",
    shadowColor: "#000000",
    shadowOpacity: 0.35,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  thumbActive: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  capsulePill: {
    flexDirection: "row",
    alignItems: "center",
    height: PLAYER_PILL.HEIGHT,
    borderRadius: PLAYER_PILL.RADIUS,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: PLAYER_PILL.BORDER_WIDTH,
    borderColor: PLAYER_THEME.BORDER,
    paddingHorizontal: PLAYER_PILL.INNER_PADDING,
    gap: 2,
  },
  pillButton: {
    width: PLAYER_PILL.BUTTON_SIZE,
    height: PLAYER_PILL.BUTTON_SIZE,
    borderRadius: PLAYER_PILL.BUTTON_RADIUS,
    alignItems: "center",
    justifyContent: "center",
  },
  actionPressed: {
    backgroundColor: PLAYER_THEME.SURFACE_PRESSED,
    transform: [{ scale: 0.94 }],
  },
});
