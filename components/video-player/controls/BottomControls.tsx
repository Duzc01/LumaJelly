import { Ionicons } from "@expo/vector-icons";
import type {
  BaseItemDto,
  ChapterInfo,
} from "@jellyfin/sdk/lib/generated-client";
import { type FC, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Slider } from "react-native-awesome-slider";
import { type SharedValue } from "react-native-reanimated";
import { ChapterList } from "@/components/chapters/ChapterList";
import { ChapterTicks } from "@/components/chapters/ChapterTicks";
import { Text } from "@/components/common/Text";
import { useControlsSafeAreaInsets } from "@/hooks/useControlsSafeAreaInsets";
import {
  chapterMarkers,
  chapterNameAt,
  hasChapterMarkers,
} from "@/utils/chapters";
import { episodeSubtitle } from "@/utils/episodeLabel";
import { ICON_SIZES, PLAYER_THEME } from "./constants";
import { TimeDisplay } from "./TimeDisplay";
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
  nextItem?: BaseItemDto | null;
  goToNextItem?: (options: { isAutoPlay?: boolean }) => void;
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
}

export const BottomControls: FC<BottomControlsProps> = ({
  item,
  chapters,
  durationMs,
  showControls,
  isPlaying,
  togglePlay,
  nextItem,
  goToNextItem,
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
}) => {
  const { t } = useTranslation();
  const insets = useControlsSafeAreaInsets();
  const [chapterListVisible, setChapterListVisible] = useState(false);

  const chapterMarkerList = useMemo(
    () => chapterMarkers(chapters, durationMs),
    [chapters, durationMs],
  );
  const hasChapters = useMemo(
    () => hasChapterMarkers(chapters, durationMs),
    [chapters, durationMs],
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

  return (
    <View
      style={{
        paddingLeft: insets.left + 20,
        paddingRight: insets.right + 20,
        paddingBottom: Math.max(insets.bottom, 10),
        paddingTop: 8,
      }}
      className={"flex flex-col"}
      pointerEvents={showControls ? "auto" : "none"}
      onTouchStart={handleControlsInteraction}
    >
      {/* Hills-style info row above scrubber: Title + inline 00:28 / 10:34 */}
      <View
        style={styles.headerRow}
        pointerEvents={showControls ? "box-none" : "none"}
      >
        <View style={styles.titleBlock}>
          <View style={styles.titleLine}>
            <Text
              className='font-semibold text-[16px] text-white shrink'
              numberOfLines={1}
            >
              {item?.Name}
            </Text>
            {item?.Type === "Episode" && (
              <Text
                className='text-[12px] text-white/65 ml-2 shrink-0'
                numberOfLines={1}
              >
                {episodeSubtitle(t, item)}
              </Text>
            )}
          </View>
          <View style={styles.metaLine}>
            <TimeDisplay
              currentTime={currentTime}
              remainingTime={remainingTime}
              durationMs={durationMs}
            />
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
      </View>

      {/* Hills-style sleek scrubber with crisp circular white thumb */}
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

      {/* Hills-style bottom action row: play/pause on left, chapters + audio + CC on right */}
      <View
        style={styles.actionRow}
        pointerEvents={showControls ? "box-none" : "none"}
      >
        <View style={styles.leftActions}>
          <Pressable
            onPress={togglePlay}
            style={({ pressed }) => [
              styles.playToggle,
              pressed && styles.actionPressed,
            ]}
            hitSlop={8}
            accessibilityRole='button'
            accessibilityLabel={isPlaying ? "Pause" : "Play"}
          >
            <Ionicons
              name={isPlaying ? "pause" : "play"}
              size={ICON_SIZES.BOTTOM + 1}
              color={PLAYER_THEME.TEXT_PRIMARY}
            />
          </Pressable>
          {item?.Type === "Episode" && nextItem && goToNextItem && (
            <Pressable
              onPress={() => goToNextItem({ isAutoPlay: false })}
              style={({ pressed }) => [
                styles.playToggle,
                pressed && styles.actionPressed,
              ]}
              hitSlop={8}
              accessibilityRole='button'
              accessibilityLabel={t("player.next_episode")}
            >
              <Ionicons
                name='play-skip-forward'
                size={ICON_SIZES.BOTTOM - 1}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Pressable>
          )}
        </View>

        <View style={styles.rightActions}>
          {hasChapters && (
            <Pressable
              onPress={() => setChapterListVisible(true)}
              hitSlop={10}
              style={({ pressed }) => [
                styles.chapterTrigger,
                pressed && styles.actionPressed,
              ]}
              accessibilityRole='button'
              accessibilityLabel={t("chapters.open")}
            >
              <Ionicons
                name='bookmarks-outline'
                size={ICON_SIZES.BOTTOM - 1}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Pressable>
          )}
          <TrackQuickPickers
            subtitleDelay={subtitleDelay}
            onSubtitleDelayChange={onSubtitleDelayChange}
            onOpenSubtitleScale={onOpenSubtitleScale}
          />
        </View>
      </View>
      <ChapterList
        visible={chapterListVisible}
        chapters={chapters}
        currentPositionMs={currentTime}
        onSeek={seekTo}
        onClose={() => setChapterListVisible(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  titleLine: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  metaLine: {
    flexDirection: "row",
    alignItems: "center",
  },
  scrubberWrap: {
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
    marginTop: 2,
  },
  leftActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  playToggle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  rightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  chapterTrigger: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  actionPressed: {
    backgroundColor: PLAYER_THEME.SURFACE_PRESSED,
    transform: [{ scale: 0.94 }],
  },
});
