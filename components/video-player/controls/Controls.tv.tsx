import type {
  BaseItemDto,
  MediaSourceInfo,
} from "@jellyfin/sdk/lib/generated-client";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams } from "expo-router";
import { useAtomValue } from "jotai";
import {
  type FC,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  findNodeHandle,
  Pressable,
  StyleSheet,
  TVFocusGuideView,
  useWindowDimensions,
  View,
  type ViewInstance,
} from "react-native";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Text } from "@/components/common/Text";
import {
  TVControlButton,
  TVNextEpisodeCountdown,
  TVSkipSegmentCard,
} from "@/components/tv";
import { TVFocusableProgressBar } from "@/components/tv/TVFocusableProgressBar";
import { TVOptionPanel } from "@/components/tv/TVOptionPanel";
import { TVSubtitlePanel } from "@/components/tv/TVSubtitlePanel";
import { HillsTheme } from "@/constants/Colors";
import { NEXT_EPISODE_COUNTDOWN_MS } from "@/constants/Playback";
import { useScaledTVTypography } from "@/constants/TVTypography";
import useRouter from "@/hooks/useAppRouter";
import { useMediaSegments } from "@/hooks/useMediaSegments";
import { usePlaybackManager } from "@/hooks/usePlaybackManager";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import type { SegmentType } from "@/hooks/useSegmentSkipper";
import { useServerVersion } from "@/hooks/useServerVersion";
import { SLEEP_TIMER_PRESETS } from "@/hooks/useSleepTimer";
import { useTrickplay } from "@/hooks/useTrickplay";
import type { TechnicalInfo } from "@/modules/mpv-player";
import type { DownloadedItem } from "@/providers/Downloads/types";
import { apiAtom } from "@/providers/JellyfinProvider";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import { useSettings } from "@/utils/atoms/settings";
import type {
  TVOptionItem,
  TVOptionModalState,
} from "@/utils/atoms/tvOptionModal";
import type { TVSubtitleModalState } from "@/utils/atoms/tvSubtitleModal";
import {
  type BitrateRequest,
  formatBitrate,
  parseBitrateParam,
  playerQualityOptions,
} from "@/utils/bitrate";
import {
  chapterNameAt,
  formatChapterTime,
  sortedChapters,
} from "@/utils/chapters";
import { resolveStartTicks } from "@/utils/directPlayer/sessionPosition";
import { episodeSubtitle } from "@/utils/episodeLabel";
import {
  getAdjacentStartTicks,
  getDefaultPlaySettings,
} from "@/utils/jellyfin/getDefaultPlaySettings";
import { isLiveTvItem } from "@/utils/jellyfin/media/isLiveTvItem";
import { getPlayingRunTimeTicks } from "@/utils/jellyfin/mediaSourceVersion";
import { streamLanguageName } from "@/utils/jellyfin/trackLabel";
import { requestTVFocus } from "@/utils/requestTVFocus";
import { scaleSize } from "@/utils/scaleSize";
import { useSegments } from "@/utils/segments";
import {
  mergeSegmentsWithManualSkip,
  useSkipIntroOutroConfig,
} from "@/utils/seriesSkipIntroOutro";
import { rememberSeriesTrackFromRow } from "@/utils/seriesTrackMemory";
import { SUBTITLES_OFF } from "@/utils/subtitles/subtitleIndex";
import {
  buildAudioMenu,
  buildSubtitleMenu,
  type TrackMenuRow,
} from "@/utils/subtitles/trackMenu";
import {
  formatPlayerTimestamp,
  formatTimeString,
  msToTicks,
  ticksToMs,
} from "@/utils/time";
import { CONTROLS_CONSTANTS, PLAYER_THEME, SPEED_PRESETS } from "./constants";
import { useVideoContext } from "./contexts/VideoContext";
import { useChapterNavigation } from "./hooks/useChapterNavigation";
import { useRemoteControl } from "./hooks/useRemoteControl";
import { useVideoTime } from "./hooks/useVideoTime";
import { SegmentSkippedNotice } from "./SegmentSkippedNotice";
import { TechnicalInfoOverlay } from "./TechnicalInfoOverlay";
import { TrickplayBubble } from "./TrickplayBubble";
import { TVEpisodeShelfOverlay } from "./TVEpisodeShelfOverlay";
import { TVSkipIntroOutroOverlay } from "./TVSkipIntroOutroOverlay";
import type { Track } from "./types";
import { useControlsTimeout } from "./useControlsTimeout";
import { PlaybackSpeedScope } from "./utils/playback-speed-settings";

interface Props {
  item: BaseItemDto;
  isPlaying: boolean;
  isSeeking: SharedValue<boolean>;
  cacheProgress: SharedValue<number>;
  progress: SharedValue<number>;
  isBuffering?: boolean;
  showControls: boolean;
  togglePlay: () => void;
  setShowControls: (shown: boolean) => void;
  mediaSource?: MediaSourceInfo | null;
  seek: (ticks: number) => void;
  play: () => void;
  pause: () => void;
  audioIndex?: number;
  subtitleIndex?: number;
  onAudioIndexChange?: (index: number) => void;
  onSubtitleIndexChange?: (index: number) => void;
  onBitrateChange?: (bitrate: BitrateRequest | undefined) => void;
  /** Combined device-volume and player mute state. */
  isMuted?: boolean;
  /** Toggles the player's own mute; omit to hide the control. */
  onToggleMute?: () => void;
  previousItem?: BaseItemDto | null;
  nextItem?: BaseItemDto | null;
  goToPreviousItem?: () => void;
  goToNextItem?: () => void;
  onRefreshSubtitleTracks?: () => Promise<
    import("@jellyfin/sdk/lib/generated-client").MediaStream[]
  >;
  addSubtitleFile?: (path: string) => void;
  subtitleDelay?: number;
  onSubtitleDelayChange?: (seconds: number) => void | Promise<void>;
  showTechnicalInfo?: boolean;
  onToggleTechnicalInfo?: () => void;
  getTechnicalInfo?: () => Promise<TechnicalInfo>;
  playMethod?: "DirectPlay" | "DirectStream" | "Transcode";
  transcodeReasons?: string[];
  isZoomedToFill?: boolean;
  onZoomToggle?: () => void;
  playbackSpeed?: number;
  setPlaybackSpeed?: (speed: number, scope: PlaybackSpeedScope) => void;
  audioDelay?: number;
  onAudioDelayChange?: (seconds: number) => void;
  volumeBoostPercent?: number;
  onVolumeBoostChange?: (percent: number) => void;
  dialogueBoostEnabled?: boolean;
  onToggleDialogueBoost?: () => void;
  monoAudioEnabled?: boolean;
  onToggleMonoAudio?: () => void;
  sleepTimerMinutes?: number | null;
  sleepTimerRemainingMinutes?: number | null;
  onSetSleepTimer?: (minutes: number) => void;
  onCancelSleepTimer?: () => void;
  downloadedFiles?: DownloadedItem[];
  playbackEnded?: boolean;
  isPlaybackReady?: boolean;
}

const TV_SEEKBAR_HEIGHT = 14;
const TV_AUTO_HIDE_TIMEOUT = 5000;
const AUDIO_SYNC_OFFSETS = [-5, -2, -1, -0.5, -0.25, 0, 0.25, 0.5, 1, 2, 5];
const VOLUME_BOOST_PRESETS = [100, 125, 150, 175, 200];

const formatTvClock = () =>
  new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

const formatTvThroughput = (
  info?: TechnicalInfo | null,
  fallbackBitrate?: number | null,
): string | null => {
  if (info?.cacheSpeed && info.cacheSpeed > 0) {
    const mbPerSec = info.cacheSpeed / (1024 * 1024);
    return mbPerSec >= 1
      ? `${mbPerSec.toFixed(1)} MB/s`
      : `${Math.round(info.cacheSpeed / 1024)} KB/s`;
  }
  const bitrate = info?.videoBitrate || fallbackBitrate || 0;
  return bitrate > 0 ? formatBitrate(bitrate) : null;
};

// Trickplay bubble positioning constants
const TV_TRICKPLAY_SCALE = 1.8;
const TV_TRICKPLAY_BUBBLE_BASE_WIDTH = CONTROLS_CONSTANTS.TILE_WIDTH * 1.5;
const TV_TRICKPLAY_BUBBLE_WIDTH =
  TV_TRICKPLAY_BUBBLE_BASE_WIDTH * TV_TRICKPLAY_SCALE;
const TV_TRICKPLAY_INTERNAL_OFFSET = 62 * TV_TRICKPLAY_SCALE;
const TV_TRICKPLAY_CENTERING_OFFSET = 98 * TV_TRICKPLAY_SCALE;
const TV_TRICKPLAY_LEFT_PADDING = 40;
const TV_TRICKPLAY_RIGHT_PADDING = 110;
const TV_TRICKPLAY_FADE_DURATION = 200;

interface TVTrickplayBubbleProps {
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
  progress: SharedValue<number>;
  max: SharedValue<number>;
  progressBarWidth: number;
  visible: boolean;
}

const TVTrickplayBubblePositioned: FC<TVTrickplayBubbleProps> = ({
  trickPlayUrl,
  trickplayInfo,
  time,
  progress,
  max,
  progressBarWidth,
  visible,
}) => {
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withTiming(visible ? 1 : 0, {
      duration: TV_TRICKPLAY_FADE_DURATION,
      easing: Easing.out(Easing.quad),
    });
  }, [visible, opacity]);

  const minX = TV_TRICKPLAY_INTERNAL_OFFSET + TV_TRICKPLAY_LEFT_PADDING;
  const maxX =
    progressBarWidth -
    TV_TRICKPLAY_BUBBLE_WIDTH +
    TV_TRICKPLAY_INTERNAL_OFFSET +
    TV_TRICKPLAY_RIGHT_PADDING;

  const animatedStyle = useAnimatedStyle(() => {
    const progressPercent = max.value > 0 ? progress.value / max.value : 0;

    const xPosition = Math.max(
      minX,
      Math.min(
        maxX,
        progressPercent * progressBarWidth -
          TV_TRICKPLAY_BUBBLE_WIDTH / 2 +
          TV_TRICKPLAY_CENTERING_OFFSET,
      ),
    );

    return {
      transform: [{ translateX: xPosition }],
      opacity: opacity.value,
    };
  });

  return (
    <Animated.View style={[styles.trickplayBubblePositioned, animatedStyle]}>
      <TrickplayBubble
        trickPlayUrl={trickPlayUrl}
        trickplayInfo={trickplayInfo}
        time={time}
        imageScale={TV_TRICKPLAY_SCALE}
      />
    </Animated.View>
  );
};

export const Controls: FC<Props> = ({
  item,
  seek,
  play: _play,
  pause: _pause,
  togglePlay,
  isPlaying,
  isSeeking,
  progress,
  cacheProgress,
  isBuffering,
  showControls,
  setShowControls,
  mediaSource,
  audioIndex,
  subtitleIndex,
  onAudioIndexChange,
  onSubtitleIndexChange,
  onBitrateChange,
  isMuted,
  onToggleMute,
  previousItem,
  nextItem: nextItemProp,
  goToPreviousItem,
  goToNextItem: goToNextItemProp,
  onRefreshSubtitleTracks,
  addSubtitleFile,
  subtitleDelay = 0,
  onSubtitleDelayChange,
  showTechnicalInfo,
  onToggleTechnicalInfo,
  getTechnicalInfo,
  playMethod,
  transcodeReasons,
  isZoomedToFill = false,
  onZoomToggle,
  playbackSpeed = 1,
  setPlaybackSpeed,
  audioDelay = 0,
  onAudioDelayChange,
  volumeBoostPercent = 100,
  onVolumeBoostChange,
  dialogueBoostEnabled = false,
  onToggleDialogueBoost,
  monoAudioEnabled = false,
  onToggleMonoAudio,
  sleepTimerMinutes = null,
  sleepTimerRemainingMinutes = null,
  onSetSleepTimer,
  onCancelSleepTimer,
  downloadedFiles,
  playbackEnded = false,
  isPlaybackReady = true,
}) => {
  const typography = useScaledTVTypography();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { t } = useTranslation();

  // Calculate progress bar width (matches the padding used in bottomInner)
  const progressBarWidth = useMemo(() => {
    const leftPadding = Math.max(insets.left, 48);
    const rightPadding = Math.max(insets.right, 48);
    return windowWidth - leftPadding - rightPadding;
  }, [windowWidth, insets.left, insets.right]);
  const api = useAtomValue(apiAtom);
  const { settings } = useSettings();
  // Decides where a matched alternate version starts, see
  // getAdjacentStartTicks. Whatever is cached will do: a server does not go
  // back a major version.
  const serverVersion = useServerVersion({
    staleTime: Number.POSITIVE_INFINITY,
  });
  const router = useRouter();
  const { playbackPosition, bitrateValue } = useLocalSearchParams<{
    playbackPosition: string;
    bitrateValue: string;
  }>();
  // Read when the item changes only: the player rewrites the param as it goes.
  const playbackPositionRef = useRef(playbackPosition);
  playbackPositionRef.current = playbackPosition;

  const { nextItem: internalNextItem } = usePlaybackManager({
    item,
    isOffline: false,
  });

  const nextItem = nextItemProp ?? internalNextItem;

  const [optionPanel, setOptionPanel] = useState<{
    id: number;
    state: NonNullable<TVOptionModalState>;
  } | null>(null);
  const optionPanelId = useRef(0);
  const showOptions = useCallback((state: NonNullable<TVOptionModalState>) => {
    optionPanelId.current += 1;
    setOptionPanel({ id: optionPanelId.current, state });
  }, []);
  const [subtitlePanel, showSubtitleModal] =
    useState<TVSubtitleModalState>(null);

  // Get subtitle tracks from VideoContext (with proper MPV index mapping)
  const { subtitleTracks: videoContextSubtitleTracks } = useVideoContext();

  // Track which button should have preferred focus when controls show
  type LastModalType =
    | "episodes"
    | "chapters"
    | "audio"
    | "subtitle"
    | "quality"
    | "speed"
    | "more"
    | null;
  const [lastOpenedModal, setLastOpenedModal] = useState<LastModalType>(null);
  const [showEpisodeShelf, setShowEpisodeShelf] = useState(false);
  const [showSkipIntroOutro, setShowSkipIntroOutro] = useState(false);
  const hasActiveOverlay = Boolean(
    optionPanel || subtitlePanel || showEpisodeShelf || showSkipIntroOutro,
  );
  const [clockText, setClockText] = useState(formatTvClock);
  const [throughputText, setThroughputText] = useState<string | null>(() =>
    formatTvThroughput(null, mediaSource?.Bitrate),
  );

  useEffect(() => {
    if (!showControls) return;
    setClockText(formatTvClock());
    const timer = setInterval(() => {
      setClockText(formatTvClock());
    }, 15_000);
    return () => clearInterval(timer);
  }, [showControls]);

  useEffect(() => {
    if (!showControls) return;
    let cancelled = false;
    const updateThroughput = async () => {
      if (getTechnicalInfo) {
        try {
          const info = await getTechnicalInfo();
          if (!cancelled) {
            setThroughputText(formatTvThroughput(info, mediaSource?.Bitrate));
          }
          return;
        } catch {
          // Fallback to mediaSource bitrate below.
        }
      }
      if (!cancelled) {
        setThroughputText(formatTvThroughput(null, mediaSource?.Bitrate));
      }
    };
    void updateThroughput();
    const timer = setInterval(() => {
      void updateThroughput();
    }, 2_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [showControls, getTechnicalInfo, mediaSource?.Bitrate]);

  // Track if play button should have focus (when showing controls via up/down D-pad)
  const [focusPlayButton, setFocusPlayButton] = useState(false);

  // State for progress bar focus and focus guide refs
  const [isProgressBarFocused, setIsProgressBarFocused] = useState(false);
  const [playButtonRef, setPlayButtonRef] = useState<ViewInstance | null>(null);
  const [backButtonRef, setBackButtonRef] = useState<ViewInstance | null>(null);
  const chromeFocused = useRef(false);
  const recoveryFrame = useRef<number | null>(null);
  const [progressBarRef, setProgressBarRef] = useState<ViewInstance | null>(
    null,
  );
  const [skipButtonRef, setSkipButtonRef] = useState<ViewInstance | null>(null);
  const [countdownButtonRef, setCountdownButtonRef] =
    useState<ViewInstance | null>(null);

  // Minimal seek bar state (shows only progress bar when seeking while controls hidden)
  const [showMinimalSeekBar, setShowMinimalSeekBar] = useState(false);
  const minimalSeekBarOpacity = useSharedValue(0);
  const minimalSeekBarTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  // Ref for the invisible focus-stealing overlay (prevents hidden buttons from receiving select events)
  const focusOverlayRef = useRef<ViewInstance>(null);

  // The row travels as the option value (same shape the TV item page uses) so
  // the selection handler can persist the pick without re-deriving its language
  // from a stream list that may have been refetched since the menu was built.
  const audioOptions: TVOptionItem<TrackMenuRow>[] = useMemo(
    () =>
      buildAudioMenu(mediaSource?.MediaStreams, {
        selectedIndex: audioIndex,
        isTranscoding: Boolean(mediaSource?.TranscodingUrl),
        formatLabel: (s) =>
          s.DisplayTitle ||
          `${streamLanguageName(s) || "Unknown"} (${s.Codec})`,
        originalLabel: t("common.original_audio"),
      }).map((row) => ({
        label: row.label,
        value: row,
        selected: row.selected,
      })),
    [mediaSource, audioIndex, t],
  );

  const handleAudioChange = useCallback(
    (row: TrackMenuRow) => {
      rememberSeriesTrackFromRow({ item, kind: "audio", row, settings });
      onAudioIndexChange?.(row.index);
    },
    [onAudioIndexChange, item, settings],
  );

  // Quality options mirror the mobile menu: value is the max bitrate as a
  // string, "max" Max (no limit) and "auto" Auto — same encoding as the
  // bitrateValue route param, so selection matching is a plain string compare.
  // A route that names none plays at the default quality, marked as such.
  const bitrateOptions: TVOptionItem<string>[] = useMemo(
    () => playerQualityOptions(t, bitrateValue, settings.defaultBitrate, item),
    [bitrateValue, settings.defaultBitrate, t, item],
  );

  const handleBitrateChange = useCallback(
    (value: string) => {
      onBitrateChange?.(parseBitrateParam(value));
    },
    [onBitrateChange],
  );

  // Re-fetch subtitle streams from the server (e.g. after a server-side
  // download) and map them to the modal's Track shape. setTrack drives the
  // player through the same handler used for manual subtitle selection.
  const refreshSubtitleTracks = useCallback(async (): Promise<Track[]> => {
    try {
      const streams = (await onRefreshSubtitleTracks?.()) ?? [];
      // Streams with no Index are dropped by the builder rather than aliased
      // onto the "disable subtitles" sentinel. The modal supplies its own
      // "None", so the off row is left out here.
      return buildSubtitleMenu(streams, {
        selectedIndex: subtitleIndex ?? SUBTITLES_OFF,
        offLabel: "",
        isTranscoding: Boolean(mediaSource?.TranscodingUrl),
        formatLabel: (s) =>
          s.DisplayTitle ||
          `${streamLanguageName(s) || "Unknown"} (${s.Codec})`,
      })
        .filter((row) => row.kind !== "off")
        .map((row) => ({
          name: row.label,
          index: row.index,
          setTrack: () => {
            // These rows are built here rather than in VideoContext, so they do
            // not pass through the write it performs — persist them directly.
            rememberSeriesTrackFromRow({
              item,
              kind: "subtitle",
              row,
              settings,
            });
            onSubtitleIndexChange?.(row.index);
          },
        }));
    } catch {
      return [];
    }
  }, [onRefreshSubtitleTracks, onSubtitleIndexChange, item, settings]);

  const {
    trickPlayUrl,
    calculateTrickplayUrl,
    trickplayInfo,
    prefetchAllTrickplayImages,
  } = useTrickplay(item, mediaSource?.Id);

  const min = useSharedValue(0);
  // The playing version's runtime: seek limit, remaining time, countdown.
  const maxMs = ticksToMs(getPlayingRunTimeTicks(item, mediaSource));
  const max = useSharedValue(maxMs);

  const controlsOpacity = useSharedValue(showControls ? 1 : 0);
  const topTranslateY = useSharedValue(showControls ? 0 : -18);
  const bottomTranslateY = useSharedValue(showControls ? 0 : 24);

  useEffect(() => {
    prefetchAllTrickplayImages();
  }, [prefetchAllTrickplayImages]);

  useEffect(() => {
    const animationConfig = {
      duration: 300,
      easing: Easing.out(Easing.quad),
    };

    controlsOpacity.value = withTiming(showControls ? 1 : 0, animationConfig);
    topTranslateY.value = withTiming(showControls ? 0 : -18, animationConfig);
    bottomTranslateY.value = withTiming(showControls ? 0 : 24, animationConfig);

    // Hide minimal seek bar immediately when normal controls show
    if (showControls) {
      setShowMinimalSeekBar(false);
      if (minimalSeekBarTimeoutRef.current) {
        clearTimeout(minimalSeekBarTimeoutRef.current);
        minimalSeekBarTimeoutRef.current = null;
      }
    }
  }, [showControls, controlsOpacity, topTranslateY, bottomTranslateY]);

  // Overlay only fades, no slide
  const overlayAnimatedStyle = useAnimatedStyle(() => ({
    opacity: controlsOpacity.value,
  }));

  const topAnimatedStyle = useAnimatedStyle(() => ({
    opacity: controlsOpacity.value,
    transform: [{ translateY: topTranslateY.value }],
  }));

  // Bottom controls fade and slide up
  const bottomAnimatedStyle = useAnimatedStyle(() => ({
    opacity: controlsOpacity.value,
    transform: [{ translateY: bottomTranslateY.value }],
  }));

  // Minimal seek bar animation
  useEffect(() => {
    const animationConfig = {
      duration: 200,
      easing: Easing.out(Easing.quad),
    };
    minimalSeekBarOpacity.value = withTiming(
      showMinimalSeekBar ? 1 : 0,
      animationConfig,
    );
  }, [showMinimalSeekBar, minimalSeekBarOpacity]);

  const minimalSeekBarAnimatedStyle = useAnimatedStyle(() => ({
    opacity: minimalSeekBarOpacity.value,
  }));

  useEffect(() => {
    if (item) {
      // Where the player starts, not the item's resume point: that is the
      // primary version's, and can lie past the end of a shorter cut.
      progress.value = ticksToMs(
        resolveStartTicks(
          playbackPositionRef.current,
          item.UserData?.PlaybackPositionTicks,
        ),
      );
    }
  }, [item, progress]);

  useEffect(() => {
    max.value = maxMs;
  }, [maxMs, max]);

  const { currentTime, remainingTime } = useVideoTime({
    progress,
    max,
    isSeeking,
    itemId: item.Id,
    initialMaxMs: maxMs,
  });

  // Chapter navigation hook
  const {
    hasChapters,
    hasPreviousChapter,
    hasNextChapter,
    goToPreviousChapter,
    goToNextChapter,
    chapterPositions,
  } = useChapterNavigation({
    chapters: item.Chapters,
    progress,
    maxMs,
    seek,
  });

  // Segment skipping (intro + outro/credits) via the unified hook.
  const offline = useOfflineMode();

  const { data: segments } = useSegments(
    item.Id ?? "",
    offline,
    downloadedFiles,
    api,
  );

  const {
    config: manualSkipConfig,
    hasSavedConfig: hasManualSkipConfig,
    isActive: hasActiveManualSkipConfig,
  } = useSkipIntroOutroConfig(item);

  const mergedSkip = useMemo(
    () =>
      mergeSegmentsWithManualSkip(
        segments,
        hasManualSkipConfig ? manualSkipConfig : null,
        maxMs > 0 ? maxMs / 1000 : undefined,
      ),
    [segments, hasManualSkipConfig, manualSkipConfig, maxMs],
  );

  const skipIntroOutroBadge = hasActiveManualSkipConfig
    ? manualSkipConfig.skipMode === "auto"
      ? t("player.skip_intro_outro.status_auto")
      : t("player.skip_intro_outro.status_on")
    : undefined;

  // Unified segment orchestration (identical mechanism on mobile and TV):
  // overlap priority + a single auto-skip driver live in the shared hook.
  const {
    activeSegment,
    skipActiveSegment,
    showSkipButton,
    isOutroActive,
    skipOutro: skipCredit,
    hasContentAfterCredits,
    skippedNotice,
  } = useMediaSegments({
    segments: mergedSkip.segments,
    currentTime,
    maxMs,
    seek,
    play: _play,
    isPlaying,
    isBuffering,
    introSkipModeOverride: mergedSkip.introSkipModeOverride,
    outroSkipModeOverride: mergedSkip.outroSkipModeOverride,
  });

  // The outro keeps its dedicated card (it composes with the Next Episode
  // countdown); the other four share the generic skip card.
  const showSkipCreditButton = isOutroActive;
  const activeSegmentType =
    isOutroActive || !activeSegment
      ? "intro"
      : (activeSegment.type.toLowerCase() as Lowercase<SegmentType>);

  // Countdown logic
  const isCountdownActive = useMemo(() => {
    // An episode has a next item when the series does; anything else only
    // when a play queue holds it, and a queue continues whatever it plays.
    if (!nextItem || settings?.autoPlayNextEpisode === false) return false;
    if (!isPlaybackReady || maxMs <= 0 || currentTime <= 0) return false;
    return remainingTime > 0 && remainingTime <= NEXT_EPISODE_COUNTDOWN_MS;
  }, [
    nextItem,
    isPlaybackReady,
    maxMs,
    currentTime,
    remainingTime,
    settings?.autoPlayNextEpisode,
  ]);

  // Simple boolean - when skip cards or countdown are visible, they have focus
  const isSkipOrCountdownVisible = useMemo(() => {
    const skipIntroVisible = showSkipButton && !isCountdownActive;
    const skipCreditsVisible =
      showSkipCreditButton &&
      (hasContentAfterCredits || !nextItem) &&
      !isCountdownActive;
    return skipIntroVisible || skipCreditsVisible || isCountdownActive;
  }, [
    showSkipButton,
    showSkipCreditButton,
    hasContentAfterCredits,
    nextItem,
    isCountdownActive,
  ]);

  // Live TV detection - check for both Program (when playing from guide) and TvChannel (when playing from channels)
  const isLiveTV = isLiveTvItem(item);

  // For live TV, determine if we're at the live edge (within 5 seconds of max)
  const LIVE_EDGE_THRESHOLD = 5000; // 5 seconds in ms

  const getFinishTime = () => {
    const now = new Date();
    const finishTime = new Date(now.getTime() + remainingTime);
    return finishTime.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  };

  const toggleControls = useCallback(() => {
    if (isSkipOrCountdownVisible || hasActiveOverlay) return;
    setShowControls(!showControls);
  }, [
    showControls,
    setShowControls,
    isSkipOrCountdownVisible,
    hasActiveOverlay,
  ]);

  const [showSeekBubble, setShowSeekBubble] = useState(false);
  const [seekBubbleTime, setSeekBubbleTime] = useState({
    hours: 0,
    minutes: 0,
    seconds: 0,
  });
  const seekBubbleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const continuousSeekRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const seekAccelerationRef = useRef(1);
  const controlsInteractionRef = useRef<() => void>(() => {});
  const goToNextItemRef = useRef<(opts?: { isAutoPlay?: boolean }) => void>(
    () => {},
  );
  const exitingRef = useRef(false);
  const [isExiting, setIsExiting] = useState(false);

  const updateSeekBubbleTime = useCallback((ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    setSeekBubbleTime({ hours, minutes, seconds });
  }, []);

  // Show minimal seek bar (only progress bar, no buttons)
  const showMinimalSeek = useCallback(() => {
    setShowMinimalSeekBar(true);

    // Clear existing timeout
    if (minimalSeekBarTimeoutRef.current) {
      clearTimeout(minimalSeekBarTimeoutRef.current);
    }

    // Auto-hide after timeout
    minimalSeekBarTimeoutRef.current = setTimeout(() => {
      setShowMinimalSeekBar(false);
    }, 2500);
  }, []);

  // Show minimal seek bar without auto-hide (for continuous seeking)
  const showMinimalSeekPersistent = useCallback(() => {
    setShowMinimalSeekBar(true);

    // Clear existing timeout - don't set a new one
    if (minimalSeekBarTimeoutRef.current) {
      clearTimeout(minimalSeekBarTimeoutRef.current);
      minimalSeekBarTimeoutRef.current = null;
    }
  }, []);

  // Start the minimal seek bar hide timeout
  const startMinimalSeekHideTimeout = useCallback(() => {
    if (minimalSeekBarTimeoutRef.current) {
      clearTimeout(minimalSeekBarTimeoutRef.current);
    }
    minimalSeekBarTimeoutRef.current = setTimeout(() => {
      setShowMinimalSeekBar(false);
    }, 2500);
  }, []);

  const hasAudioTools = Boolean(
    onAudioDelayChange ||
      onVolumeBoostChange ||
      onToggleDialogueBoost ||
      onToggleMonoAudio,
  );

  const handleOpenAudioSyncSheet = useCallback(() => {
    if (!onAudioDelayChange) return;
    showOptions({
      title: t("player.audio_sync"),
      options: AUDIO_SYNC_OFFSETS.map((seconds) => ({
        label: `${seconds > 0 ? "+" : ""}${seconds} s`,
        value: seconds,
        selected: audioDelay === seconds,
      })),
      onSelect: (seconds: number) => {
        onAudioDelayChange(seconds);
      },
    });
  }, [showOptions, t, audioDelay, onAudioDelayChange]);

  const handleOpenVolumeBoostSheet = useCallback(() => {
    if (!onVolumeBoostChange) return;
    showOptions({
      title: t("player.volume_boost"),
      options: VOLUME_BOOST_PRESETS.map((percent) => ({
        label: percent === 100 ? t("audiobooks.sleep.off") : `${percent}%`,
        value: percent,
        selected: volumeBoostPercent === percent,
      })),
      onSelect: (percent: number) => {
        onVolumeBoostChange(percent);
      },
    });
  }, [showOptions, t, volumeBoostPercent, onVolumeBoostChange]);

  const handleOpenAudioSheet = useCallback(() => {
    setLastOpenedModal("audio");
    type AudioOptionValue =
      | { kind: "track"; row: TrackMenuRow }
      | { kind: "audio_sync" }
      | { kind: "volume_boost" }
      | { kind: "dialogue_boost" }
      | { kind: "mono_audio" };

    const options: TVOptionItem<AudioOptionValue>[] = audioOptions.map(
      (option) => ({
        label: option.label,
        sublabel: option.sublabel,
        value: { kind: "track", row: option.value },
        selected: option.selected,
      }),
    );

    if (onAudioDelayChange) {
      options.push({
        label: t("player.audio_sync"),
        sublabel: `${audioDelay > 0 ? "+" : ""}${audioDelay} s`,
        value: { kind: "audio_sync" },
        selected: audioDelay !== 0,
      });
    }
    if (onVolumeBoostChange) {
      options.push({
        label: t("player.volume_boost"),
        sublabel:
          volumeBoostPercent > 100
            ? `${volumeBoostPercent}%`
            : t("audiobooks.sleep.off"),
        value: { kind: "volume_boost" },
        selected: volumeBoostPercent > 100,
      });
    }
    if (onToggleDialogueBoost) {
      options.push({
        label: t("player.dialogue_boost"),
        value: { kind: "dialogue_boost" },
        selected: dialogueBoostEnabled,
      });
    }
    if (onToggleMonoAudio) {
      options.push({
        label: t("player.mono_audio"),
        value: { kind: "mono_audio" },
        selected: monoAudioEnabled,
      });
    }

    showOptions({
      title: t("item_card.audio"),
      options,
      onSelect: (selected: AudioOptionValue) => {
        if (selected.kind === "track") {
          handleAudioChange(selected.row);
        } else if (selected.kind === "audio_sync") {
          handleOpenAudioSyncSheet();
        } else if (selected.kind === "volume_boost") {
          handleOpenVolumeBoostSheet();
        } else if (selected.kind === "dialogue_boost") {
          onToggleDialogueBoost?.();
        } else if (selected.kind === "mono_audio") {
          onToggleMonoAudio?.();
        }
      },
      deferApplyUntilDismissed: true,
    });
    controlsInteractionRef.current();
  }, [
    showOptions,
    t,
    audioOptions,
    handleAudioChange,
    onAudioDelayChange,
    audioDelay,
    onVolumeBoostChange,
    volumeBoostPercent,
    onToggleDialogueBoost,
    dialogueBoostEnabled,
    onToggleMonoAudio,
    monoAudioEnabled,
    handleOpenAudioSyncSheet,
    handleOpenVolumeBoostSheet,
  ]);

  const handleOpenEpisodesOverlay = useCallback(() => {
    setLastOpenedModal("episodes");
    setShowEpisodeShelf(true);
    controlsInteractionRef.current();
  }, []);

  const handleCloseEpisodesOverlay = useCallback(() => {
    setShowEpisodeShelf(false);
    setShowControls(true);
    controlsInteractionRef.current();
  }, [setShowControls]);

  const handleCloseSkipIntroOutro = useCallback(() => {
    setShowSkipIntroOutro(false);
    setShowControls(true);
    controlsInteractionRef.current();
  }, [setShowControls]);

  const handleOpenChaptersSheet = useCallback(() => {
    const ordered = sortedChapters(item.Chapters);
    if (ordered.length === 0) return;
    setLastOpenedModal("chapters");
    let activeIndex = -1;
    for (let index = ordered.length - 1; index >= 0; index -= 1) {
      const startMs = ordered[index]?.positionMs ?? 0;
      if (currentTime >= startMs) {
        activeIndex = index;
        break;
      }
    }
    showOptions({
      title: t("chapters.title"),
      options: ordered.map((entry, index) => ({
        label:
          entry.chapter.Name?.trim() ||
          t("chapters.chapter_number", { number: index + 1 }),
        sublabel: formatChapterTime(entry.positionMs),
        value: entry.positionMs,
        selected: index === activeIndex,
      })),
      onSelect: (targetMs: number) => {
        progress.value = targetMs;
        seek(targetMs);
      },
    });
    controlsInteractionRef.current();
  }, [item.Chapters, currentTime, showOptions, t, progress, seek]);

  const handleOpenSpeedSheet = useCallback(() => {
    if (!setPlaybackSpeed) return;
    setLastOpenedModal("speed");
    showOptions({
      title: t("playback_speed.title"),
      options: [...SPEED_PRESETS].reverse().map((preset) => ({
        label: `${preset}x`,
        value: preset,
        selected: Math.abs(playbackSpeed - preset) < 0.01,
      })),
      onSelect: (speed: number) => {
        setPlaybackSpeed(speed, PlaybackSpeedScope.Media);
      },
    });
    controlsInteractionRef.current();
  }, [setPlaybackSpeed, showOptions, t, playbackSpeed]);

  const handleOpenSleepTimerSheet = useCallback(() => {
    if (!onSetSleepTimer || !onCancelSleepTimer) return;
    type TimerOptionValue = number | "off";
    const options: TVOptionItem<TimerOptionValue>[] = SLEEP_TIMER_PRESETS.map(
      (minutes) => ({
        label: `${minutes} min`,
        value: minutes,
        selected: sleepTimerMinutes === minutes,
      }),
    );
    if (sleepTimerMinutes !== null) {
      options.unshift({
        label: t("player.sleep_timer_off"),
        value: "off",
        selected: false,
      });
    }
    showOptions({
      title: t("player.sleep_timer"),
      options,
      onSelect: (value: TimerOptionValue) => {
        if (value === "off") {
          onCancelSleepTimer();
        } else {
          onSetSleepTimer(value);
        }
      },
    });
  }, [onSetSleepTimer, onCancelSleepTimer, sleepTimerMinutes, showOptions, t]);

  const canConfigureSkipIntroOutro = !isLiveTV;
  const hasMoreMenuItems = Boolean(
    canConfigureSkipIntroOutro ||
      (onSetSleepTimer && onCancelSleepTimer) ||
      onZoomToggle ||
      getTechnicalInfo,
  );

  const handleOpenMoreSheet = useCallback(() => {
    setLastOpenedModal("more");
    type MoreOptionValue =
      | "skip_intro_outro"
      | "sleep_timer"
      | "zoom_to_fill"
      | "technical_info";
    const options: TVOptionItem<MoreOptionValue>[] = [];

    if (canConfigureSkipIntroOutro) {
      options.push({
        label: t("player.skip_intro_outro.title"),
        sublabel: skipIntroOutroBadge,
        value: "skip_intro_outro",
        selected: Boolean(skipIntroOutroBadge),
      });
    }
    if (onSetSleepTimer && onCancelSleepTimer) {
      const remainingLabel =
        sleepTimerRemainingMinutes != null
          ? `${sleepTimerRemainingMinutes} min`
          : sleepTimerMinutes != null
            ? `${sleepTimerMinutes} min`
            : undefined;
      options.push({
        label: t("player.sleep_timer"),
        sublabel: remainingLabel,
        value: "sleep_timer",
        selected: sleepTimerMinutes !== null,
      });
    }
    if (onZoomToggle) {
      options.push({
        label: t("player.zoom_to_fill"),
        value: "zoom_to_fill",
        selected: isZoomedToFill,
      });
    }
    if (getTechnicalInfo && onToggleTechnicalInfo) {
      options.push({
        label: showTechnicalInfo
          ? t("player.menu.hide_technical_info")
          : t("player.menu.show_technical_info"),
        value: "technical_info",
        selected: Boolean(showTechnicalInfo),
      });
    }

    showOptions({
      title: t("player.menu.playback_options"),
      options,
      onSelect: (action: MoreOptionValue) => {
        if (action === "skip_intro_outro") {
          setShowSkipIntroOutro(true);
        } else if (action === "sleep_timer") {
          handleOpenSleepTimerSheet();
        } else if (action === "zoom_to_fill") {
          onZoomToggle?.();
        } else if (action === "technical_info") {
          onToggleTechnicalInfo?.();
        }
      },
      deferApplyUntilDismissed: true,
    });
    controlsInteractionRef.current();
  }, [
    canConfigureSkipIntroOutro,
    t,
    skipIntroOutroBadge,
    onSetSleepTimer,
    onCancelSleepTimer,
    sleepTimerRemainingMinutes,
    sleepTimerMinutes,
    onZoomToggle,
    isZoomedToFill,
    getTechnicalInfo,
    onToggleTechnicalInfo,
    showTechnicalInfo,
    showOptions,
    handleOpenSleepTimerSheet,
  ]);

  const handleOpenQualitySheet = useCallback(() => {
    setLastOpenedModal("quality");
    showOptions({
      title: t("item_card.quality"),
      options: bitrateOptions,
      onSelect: handleBitrateChange,
      // Changing quality replaces the player route (stream re-negotiation);
      // apply it after the modal is dismissed so it isn't swallowed.
      deferApplyUntilDismissed: true,
    });
    controlsInteractionRef.current();
  }, [showOptions, t, bitrateOptions, handleBitrateChange]);

  const handleLocalSubtitleDownloaded = useCallback(
    (path: string) => {
      addSubtitleFile?.(path);
    },
    [addSubtitleFile],
  );

  const handleOpenSubtitleSheet = useCallback(() => {
    setLastOpenedModal("subtitle");
    const tracks = videoContextSubtitleTracks ?? [];
    // The modal renders its own "None" row.
    const disableTrack = tracks.find((track) => track.index === SUBTITLES_OFF);
    showSubtitleModal({
      item,
      mediaSourceId: mediaSource?.Id,
      subtitleTracks: tracks.filter((track) => track.index !== SUBTITLES_OFF),
      currentSubtitleIndex: subtitleIndex ?? -1,
      subtitleDelay,
      onSubtitleDelayChange,
      // In-player selection can navigate (replacePlayer for burn-in switches);
      // apply it after the modal route is dismissed so it isn't swallowed.
      deferApplyUntilDismissed: true,
      onDisableSubtitles:
        disableTrack?.setTrack ??
        (() => onSubtitleIndexChange?.(SUBTITLES_OFF)),
      onLocalSubtitleDownloaded: handleLocalSubtitleDownloaded,
      refreshSubtitleTracks: onRefreshSubtitleTracks
        ? refreshSubtitleTracks
        : undefined,
    });
    controlsInteractionRef.current();
  }, [
    showSubtitleModal,
    item,
    mediaSource?.Id,
    videoContextSubtitleTracks,
    subtitleIndex,
    subtitleDelay,
    onSubtitleDelayChange,
    onSubtitleIndexChange,
    handleLocalSubtitleDownloaded,
    onRefreshSubtitleTracks,
    refreshSubtitleTracks,
  ]);

  const effectiveProgress = useSharedValue(0);

  const SEEK_THRESHOLD_MS = 5000;

  useAnimatedReaction(
    () => progress.value,
    (current, _previous) => {
      const progressUnit = CONTROLS_CONSTANTS.PROGRESS_UNIT_MS;
      const progressDiff = Math.abs(current - effectiveProgress.value);
      if (progressDiff >= progressUnit) {
        if (progressDiff >= SEEK_THRESHOLD_MS) {
          effectiveProgress.value = withTiming(current, {
            duration: 200,
            easing: Easing.out(Easing.quad),
          });
        } else {
          effectiveProgress.value = current;
        }
      }
    },
    [],
  );

  const handleSeekForwardButton = useCallback(() => {
    // For live TV, check if we're already at the live edge
    if (isLiveTV && max.value - progress.value < LIVE_EDGE_THRESHOLD) {
      // Already at live edge, don't seek further
      controlsInteractionRef.current();
      return;
    }

    const newPosition = Math.min(max.value, progress.value + 30 * 1000);
    progress.value = newPosition;
    seek(newPosition);

    calculateTrickplayUrl(msToTicks(newPosition));
    updateSeekBubbleTime(newPosition);
    setShowSeekBubble(true);

    if (seekBubbleTimeoutRef.current) {
      clearTimeout(seekBubbleTimeoutRef.current);
    }
    seekBubbleTimeoutRef.current = setTimeout(() => {
      setShowSeekBubble(false);
    }, 2000);

    controlsInteractionRef.current();
  }, [
    progress,
    max,
    seek,
    calculateTrickplayUrl,
    updateSeekBubbleTime,
    isLiveTV,
  ]);

  const handleSeekBackwardButton = useCallback(() => {
    const newPosition = Math.max(min.value, progress.value - 30 * 1000);
    progress.value = newPosition;
    seek(newPosition);

    calculateTrickplayUrl(msToTicks(newPosition));
    updateSeekBubbleTime(newPosition);
    setShowSeekBubble(true);

    if (seekBubbleTimeoutRef.current) {
      clearTimeout(seekBubbleTimeoutRef.current);
    }
    seekBubbleTimeoutRef.current = setTimeout(() => {
      setShowSeekBubble(false);
    }, 2000);

    controlsInteractionRef.current();
  }, [progress, min, seek, calculateTrickplayUrl, updateSeekBubbleTime]);

  // Progress bar D-pad seeking (10s increments for finer control)
  const handleProgressSeekRight = useCallback(() => {
    // For live TV, check if we're already at the live edge
    if (isLiveTV && max.value - progress.value < LIVE_EDGE_THRESHOLD) {
      // Already at live edge, don't seek further
      controlsInteractionRef.current();
      return;
    }

    const newPosition = Math.min(max.value, progress.value + 10 * 1000);
    progress.value = newPosition;
    seek(newPosition);

    calculateTrickplayUrl(msToTicks(newPosition));
    updateSeekBubbleTime(newPosition);
    setShowSeekBubble(true);

    if (seekBubbleTimeoutRef.current) {
      clearTimeout(seekBubbleTimeoutRef.current);
    }
    seekBubbleTimeoutRef.current = setTimeout(() => {
      setShowSeekBubble(false);
    }, 2000);

    controlsInteractionRef.current();
  }, [
    progress,
    max,
    seek,
    calculateTrickplayUrl,
    updateSeekBubbleTime,
    isLiveTV,
  ]);

  const handleProgressSeekLeft = useCallback(() => {
    const newPosition = Math.max(min.value, progress.value - 10 * 1000);
    progress.value = newPosition;
    seek(newPosition);

    calculateTrickplayUrl(msToTicks(newPosition));
    updateSeekBubbleTime(newPosition);
    setShowSeekBubble(true);

    if (seekBubbleTimeoutRef.current) {
      clearTimeout(seekBubbleTimeoutRef.current);
    }
    seekBubbleTimeoutRef.current = setTimeout(() => {
      setShowSeekBubble(false);
    }, 2000);

    controlsInteractionRef.current();
  }, [progress, min, seek, calculateTrickplayUrl, updateSeekBubbleTime]);

  // Minimal seek mode handlers (only show progress bar, not full controls)
  const handleMinimalSeekRight = useCallback(() => {
    // For live TV, check if we're already at the live edge
    if (isLiveTV && max.value - progress.value < LIVE_EDGE_THRESHOLD) {
      // Already at live edge, don't seek further
      return;
    }

    const newPosition = Math.min(max.value, progress.value + 10 * 1000);
    progress.value = newPosition;
    seek(newPosition);

    calculateTrickplayUrl(msToTicks(newPosition));
    updateSeekBubbleTime(newPosition);
    setShowSeekBubble(true);

    // Show minimal seek bar and reset its timeout
    showMinimalSeek();

    if (seekBubbleTimeoutRef.current) {
      clearTimeout(seekBubbleTimeoutRef.current);
    }
    seekBubbleTimeoutRef.current = setTimeout(() => {
      setShowSeekBubble(false);
    }, 2000);
  }, [
    progress,
    max,
    seek,
    calculateTrickplayUrl,
    updateSeekBubbleTime,
    showMinimalSeek,
    isLiveTV,
  ]);

  const handleMinimalSeekLeft = useCallback(() => {
    const newPosition = Math.max(min.value, progress.value - 10 * 1000);
    progress.value = newPosition;
    seek(newPosition);

    calculateTrickplayUrl(msToTicks(newPosition));
    updateSeekBubbleTime(newPosition);
    setShowSeekBubble(true);

    // Show minimal seek bar and reset its timeout
    showMinimalSeek();

    if (seekBubbleTimeoutRef.current) {
      clearTimeout(seekBubbleTimeoutRef.current);
    }
    seekBubbleTimeoutRef.current = setTimeout(() => {
      setShowSeekBubble(false);
    }, 2000);
  }, [
    progress,
    min,
    seek,
    calculateTrickplayUrl,
    updateSeekBubbleTime,
    showMinimalSeek,
  ]);

  // Continuous seeking functions (for button long-press and D-pad long-press)
  const stopContinuousSeeking = useCallback(() => {
    if (continuousSeekRef.current) {
      clearInterval(continuousSeekRef.current);
      continuousSeekRef.current = null;
    }
    seekAccelerationRef.current = 1;

    if (seekBubbleTimeoutRef.current) {
      clearTimeout(seekBubbleTimeoutRef.current);
    }
    seekBubbleTimeoutRef.current = setTimeout(() => {
      setShowSeekBubble(false);
    }, 2000);

    // Start minimal seekbar hide timeout (if it's showing)
    startMinimalSeekHideTimeout();
  }, [startMinimalSeekHideTimeout]);

  const startContinuousSeekForward = useCallback(() => {
    // For live TV, check if we're already at the live edge
    if (isLiveTV && max.value - progress.value < LIVE_EDGE_THRESHOLD) {
      // Already at live edge, don't start continuous seeking
      return;
    }

    seekAccelerationRef.current = 1;

    handleSeekForwardButton();

    continuousSeekRef.current = setInterval(() => {
      // For live TV, stop continuous seeking when we hit the live edge
      if (isLiveTV && max.value - progress.value < LIVE_EDGE_THRESHOLD) {
        stopContinuousSeeking();
        return;
      }

      const seekAmount =
        CONTROLS_CONSTANTS.LONG_PRESS_INITIAL_SEEK *
        seekAccelerationRef.current *
        1000;
      const newPosition = Math.min(max.value, progress.value + seekAmount);
      progress.value = newPosition;
      seek(newPosition);

      calculateTrickplayUrl(msToTicks(newPosition));
      updateSeekBubbleTime(newPosition);

      seekAccelerationRef.current = Math.min(
        seekAccelerationRef.current *
          CONTROLS_CONSTANTS.LONG_PRESS_ACCELERATION,
        CONTROLS_CONSTANTS.LONG_PRESS_MAX_ACCELERATION,
      );

      controlsInteractionRef.current();
    }, CONTROLS_CONSTANTS.LONG_PRESS_INTERVAL);
  }, [
    handleSeekForwardButton,
    max,
    progress,
    seek,
    calculateTrickplayUrl,
    updateSeekBubbleTime,
    isLiveTV,
    stopContinuousSeeking,
  ]);

  const startContinuousSeekBackward = useCallback(() => {
    seekAccelerationRef.current = 1;

    handleSeekBackwardButton();

    continuousSeekRef.current = setInterval(() => {
      const seekAmount =
        CONTROLS_CONSTANTS.LONG_PRESS_INITIAL_SEEK *
        seekAccelerationRef.current *
        1000;
      const newPosition = Math.max(min.value, progress.value - seekAmount);
      progress.value = newPosition;
      seek(newPosition);

      calculateTrickplayUrl(msToTicks(newPosition));
      updateSeekBubbleTime(newPosition);

      seekAccelerationRef.current = Math.min(
        seekAccelerationRef.current *
          CONTROLS_CONSTANTS.LONG_PRESS_ACCELERATION,
        CONTROLS_CONSTANTS.LONG_PRESS_MAX_ACCELERATION,
      );

      controlsInteractionRef.current();
    }, CONTROLS_CONSTANTS.LONG_PRESS_INTERVAL);
  }, [
    handleSeekBackwardButton,
    min,
    progress,
    seek,
    calculateTrickplayUrl,
    updateSeekBubbleTime,
  ]);

  // D-pad long press handlers - show minimal seekbar when controls are hidden
  const handleDpadLongSeekForward = useCallback(() => {
    if (!showControls) {
      showMinimalSeekPersistent();
    }
    startContinuousSeekForward();
  }, [showControls, showMinimalSeekPersistent, startContinuousSeekForward]);

  const handleDpadLongSeekBackward = useCallback(() => {
    if (!showControls) {
      showMinimalSeekPersistent();
    }
    startContinuousSeekBackward();
  }, [showControls, showMinimalSeekPersistent, startContinuousSeekBackward]);

  // Callback for remote interactions to reset timeout
  const handleRemoteInteraction = useCallback(() => {
    controlsInteractionRef.current();
  }, []);

  // Callback for up/down D-pad - show controls with play button focused
  const handleVerticalDpad = useCallback(() => {
    if (isSkipOrCountdownVisible || hasActiveOverlay) return;
    setFocusPlayButton(true);
    setShowControls(true);
  }, [setShowControls, isSkipOrCountdownVisible, hasActiveOverlay]);

  const hideControls = useCallback(() => {
    setShowControls(false);
    setFocusPlayButton(false);
    // Reset so the next re-show focuses the play button. lastOpenedModal only
    // exists to restore focus to the audio/subtitle/techInfo button right
    // after returning from that sheet; once the controls have hidden, that
    // moment has passed. Without this reset, the show-side focus effect below
    // (gated on lastOpenedModal === null) would never fire again after a
    // sheet was opened once, leaving focus stranded on the invisible overlay.
    setLastOpenedModal(null);
  }, [setShowControls]);

  const handleMenuPress = useCallback(() => {
    if (optionPanel || subtitlePanel) {
      setOptionPanel(null);
      showSubtitleModal(null);
      return;
    }
    if (showEpisodeShelf) {
      setShowEpisodeShelf(false);
      setShowControls(true);
      controlsInteractionRef.current();
      return;
    }
    if (showSkipIntroOutro) {
      setShowSkipIntroOutro(false);
      setShowControls(true);
      controlsInteractionRef.current();
      return;
    }
    if (showControls) {
      hideControls();
      return;
    }
    setFocusPlayButton(true);
    setShowControls(true);
    controlsInteractionRef.current();
  }, [
    optionPanel,
    subtitlePanel,
    showEpisodeShelf,
    showSkipIntroOutro,
    showControls,
    hideControls,
    setShowControls,
  ]);

  // When controls hide (and no skip/countdown overlay is visible), move focus
  // to the invisible overlay so hidden buttons can't receive select events.
  // The control buttons are also made non-focusable while hidden (focusable=
  // {showControls}), so the native focus engine can't strand focus on an
  // invisible button — this just parks focus on a valid target.
  // NOTE: must be requestTVFocus(), not focus() — on react-native-tvos,
  // View.focus() is a silent no-op unless the enableImperativeFocus feature
  // flag is set (it only dispatches for TextInputs by default).
  // A single call races the fade-out/native focus engine and occasionally
  // no-ops, so retry across a few frames until it takes.
  useEffect(() => {
    if (!showControls && !isSkipOrCountdownVisible && !hasActiveOverlay) {
      let raf = 0;
      let attempts = 0;
      const tryFocus = () => {
        requestTVFocus(focusOverlayRef.current);
        attempts += 1;
        // ~5 frames of retries; harmless since nothing else is focusable
        // while the controls are hidden.
        if (attempts < 5) {
          raf = requestAnimationFrame(tryFocus);
        }
      };
      const t = setTimeout(tryFocus, 50);
      return () => {
        clearTimeout(t);
        if (raf) cancelAnimationFrame(raf);
      };
    }
  }, [showControls, isSkipOrCountdownVisible, hasActiveOverlay]);

  // When controls are (re)shown with the intent to focus the play button,
  // explicitly move focus to it. `hasTVPreferredFocus` is only reliably
  // honored on mount, and these buttons never unmount (they just toggle
  // focusable), so toggling the prop true→false doesn't re-grab focus — the
  // native engine otherwise leaves focus stranded on the invisible overlay.
  // Mirror the hide-side steal (requestTVFocus, see note above) with the
  // same frame-retry to beat the race.
  useEffect(() => {
    if (
      showControls &&
      focusPlayButton &&
      !isCountdownActive &&
      lastOpenedModal === null &&
      !isSkipOrCountdownVisible &&
      !hasActiveOverlay &&
      playButtonRef
    ) {
      let raf = 0;
      let attempts = 0;
      const tryFocus = () => {
        requestTVFocus(playButtonRef);
        attempts += 1;
        if (attempts < 5) {
          raf = requestAnimationFrame(tryFocus);
        }
      };
      const t = setTimeout(tryFocus, 50);
      return () => {
        clearTimeout(t);
        if (raf) cancelAnimationFrame(raf);
      };
    }
  }, [
    showControls,
    focusPlayButton,
    isCountdownActive,
    lastOpenedModal,
    isSkipOrCountdownVisible,
    hasActiveOverlay,
    playButtonRef,
  ]);

  const handleBack = useCallback(() => {
    router.back();
  }, [router]);

  const handleWillExit = useCallback(() => {
    exitingRef.current = true;
    setIsExiting(true);
  }, []);

  const handleCancelExit = useCallback(() => {
    exitingRef.current = false;
    setIsExiting(false);
  }, []);

  useEffect(() => {
    if (!showControls || hasActiveOverlay) chromeFocused.current = false;
    return () => {
      if (recoveryFrame.current !== null) {
        cancelAnimationFrame(recoveryFrame.current);
        recoveryFrame.current = null;
      }
    };
  }, [showControls, hasActiveOverlay]);

  const recoverChromeFocus = () => {
    if (chromeFocused.current || recoveryFrame.current !== null) return;
    recoveryFrame.current = requestAnimationFrame(() => {
      recoveryFrame.current = null;
      if (!chromeFocused.current) requestTVFocus(playButtonRef);
    });
  };

  const onChromeFocus = () => {
    chromeFocused.current = true;
  };
  const onChromeBlur = () => {
    chromeFocused.current = false;
  };

  const { isSliding: isRemoteSliding } = useRemoteControl({
    showControls: showControls,
    disableSeeking: hasActiveOverlay,
    toggleControls,
    togglePlay,
    isProgressBarFocused,
    onSeekLeft: handleProgressSeekLeft,
    onSeekRight: handleProgressSeekRight,
    onMinimalSeekLeft: handleMinimalSeekLeft,
    onMinimalSeekRight: handleMinimalSeekRight,
    onInteraction: handleRemoteInteraction,
    onLongSeekLeftStart: handleDpadLongSeekBackward,
    onLongSeekRightStart: handleDpadLongSeekForward,
    onLongSeekStop: stopContinuousSeeking,
    onVerticalDpad: handleVerticalDpad,
    onUnfocusedSelect: handleVerticalDpad,
    onChromeNavigation: recoverChromeFocus,
    onMenuPress: handleMenuPress,
    onHideControls: hideControls,
    onBack: handleBack,
    onWillExit: handleWillExit,
    onCancelExit: handleCancelExit,
    videoTitle: item?.Name ?? undefined,
  });

  const { handleControlsInteraction } = useControlsTimeout({
    showControls: showControls,
    isSliding: isRemoteSliding,
    episodeView: hasActiveOverlay,
    onHideControls: hideControls,
    timeout: TV_AUTO_HIDE_TIMEOUT,
    disabled: hasActiveOverlay,
  });

  controlsInteractionRef.current = handleControlsInteraction;

  const handlePlayPauseButton = useCallback(() => {
    togglePlay();
    controlsInteractionRef.current();
  }, [togglePlay]);

  const handleToggleMuteButton = useCallback(() => {
    onToggleMute?.();
    controlsInteractionRef.current();
  }, [onToggleMute]);

  const handlePreviousItem = useCallback(() => {
    if (goToPreviousItem) {
      goToPreviousItem();
    }
    controlsInteractionRef.current();
  }, [goToPreviousItem]);

  const handleNextItemButton = useCallback(() => {
    if (goToNextItemProp) {
      goToNextItemProp();
    } else {
      goToNextItemRef.current({ isAutoPlay: false });
    }
    controlsInteractionRef.current();
  }, [goToNextItemProp]);

  const goToNextItem = useCallback(
    ({ isAutoPlay: _isAutoPlay }: { isAutoPlay?: boolean } = {}) => {
      if (!nextItem || !settings) {
        return;
      }

      // Use the live selection passed down from the player (currentSubtitleIndex
      // / currentAudioIndex), not the stale URL params the episode started with.
      // This path runs on autoplay; the manual "Next" button uses goToNextItemProp.
      const previousIndexes = {
        subtitleIndex,
        audioIndex,
      };

      const {
        mediaSource: newMediaSource,
        audioIndex: defaultAudioIndex,
        subtitleIndex: defaultSubtitleIndex,
      } = getDefaultPlaySettings(nextItem, settings, {
        indexes: previousIndexes,
        source: mediaSource ?? undefined,
        offline,
      });

      const queryParams = new URLSearchParams({
        itemId: nextItem.Id ?? "",
        audioIndex: defaultAudioIndex?.toString() ?? "",
        subtitleIndex: defaultSubtitleIndex?.toString() ?? "",
        mediaSourceId: newMediaSource?.Id ?? "",
        bitrateValue: bitrateValue?.toString() ?? "",
        playbackPosition:
          getAdjacentStartTicks(
            nextItem,
            newMediaSource,
            offline,
            serverVersion,
          )?.toString() ?? "",
      }).toString();

      router.replace(`player/direct-player?${queryParams}` as any);
    },
    [
      nextItem,
      settings,
      subtitleIndex,
      audioIndex,
      mediaSource,
      bitrateValue,
      router,
      offline,
      serverVersion,
    ],
  );

  const handleSelectEpisode = useCallback(
    (targetEpisode: BaseItemDto) => {
      if (!targetEpisode.Id || targetEpisode.Id === item.Id) {
        setShowEpisodeShelf(false);
        return;
      }
      setShowEpisodeShelf(false);
      const {
        mediaSource: nextMediaSource,
        audioIndex: nextAudioIndex,
        subtitleIndex: nextSubtitleIndex,
      } = settings
        ? getDefaultPlaySettings(targetEpisode, settings, {
            indexes: { subtitleIndex, audioIndex },
            source: mediaSource ?? undefined,
            offline,
          })
        : {
            mediaSource: targetEpisode.MediaSources?.[0],
            audioIndex: undefined,
            subtitleIndex: undefined,
          };

      const queryParams = new URLSearchParams({
        itemId: targetEpisode.Id,
        audioIndex: nextAudioIndex?.toString() ?? "",
        subtitleIndex: nextSubtitleIndex?.toString() ?? "",
        mediaSourceId: nextMediaSource?.Id ?? "",
        bitrateValue: bitrateValue?.toString() ?? "",
        playbackPosition:
          targetEpisode.UserData?.PlaybackPositionTicks?.toString() ?? "0",
      }).toString();

      router.replace(`player/direct-player?${queryParams}` as any);
    },
    [
      item.Id,
      settings,
      subtitleIndex,
      audioIndex,
      mediaSource,
      offline,
      bitrateValue,
      router,
    ],
  );

  goToNextItemRef.current = goToNextItem;

  const autoAdvancedItemRef = useRef<string | null>(null);
  useEffect(() => {
    autoAdvancedItemRef.current = null;
  }, [item.Id]);

  const handleAutoPlayFinish = useCallback(() => {
    if (exitingRef.current) return;
    if (item.Id && autoAdvancedItemRef.current === item.Id) return;
    autoAdvancedItemRef.current = item.Id ?? null;
    goToNextItem({ isAutoPlay: true });
  }, [goToNextItem, item.Id]);

  useEffect(() => {
    if (!playbackEnded || !item.Id) return;
    if (!nextItem || settings?.autoPlayNextEpisode === false) return;
    handleAutoPlayFinish();
  }, [
    playbackEnded,
    item.Id,
    nextItem,
    settings?.autoPlayNextEpisode,
    handleAutoPlayFinish,
  ]);

  const controlsFocusable = showControls && !hasActiveOverlay;
  const playFocus = findNodeHandle(playButtonRef) ?? undefined;
  const backFocus = findNodeHandle(backButtonRef) ?? undefined;
  const progressFocus = isLiveTV
    ? undefined
    : (findNodeHandle(progressBarRef) ?? undefined);
  const nextFocusUp = progressFocus ?? backFocus;
  const promptFocus =
    findNodeHandle(skipButtonRef ?? countdownButtonRef) ?? undefined;
  const hasSeriesEpisodes = Boolean(item.Type === "Episode" && item.SeriesId);
  const currentChapterName = useMemo(
    () => chapterNameAt(currentTime, item.Chapters),
    [item.Chapters, currentTime],
  );
  const horizontalEdge = Math.max(insets.left, insets.right, scaleSize(44));
  const playMethodBadge =
    playMethod === "Transcode" ? "TC" : playMethod ? "HW+" : null;
  const subtitleMeta =
    item?.Type === "Episode"
      ? episodeSubtitle(t, item)
      : item?.Type === "Movie" && item?.ProductionYear
        ? String(item.ProductionYear)
        : undefined;
  const metadataLine = [item?.Name, subtitleMeta, currentChapterName]
    .filter(Boolean)
    .join(" · ");
  const hasTopRightActions = Boolean(
    onZoomToggle ||
      (onBitrateChange && !offline && !isLiveTV) ||
      hasMoreMenuItems,
  );

  return (
    <View style={styles.controlsContainer} pointerEvents='box-none'>
      <Animated.View
        style={[
          styles.scrimsLayer,
          overlayAnimatedStyle,
          hasActiveOverlay && styles.chromeHidden,
        ]}
        pointerEvents='none'
      >
        <LinearGradient
          colors={[PLAYER_THEME.SCRIM_TOP, "transparent"]}
          style={styles.topScrim}
        />
        <View style={styles.scrimSpacer} />
        <LinearGradient
          colors={["transparent", PLAYER_THEME.SCRIM_BOTTOM]}
          style={styles.bottomScrim}
        />
      </Animated.View>

      {/* Invisible overlay that steals focus when controls are hidden.
          Prevents hidden control buttons from receiving select/enter events
          from the TV remote. Pressing center button here toggles play/pause. */}
      <Pressable
        ref={focusOverlayRef}
        style={styles.focusStealingOverlay}
        pointerEvents={
          showControls || isSkipOrCountdownVisible || hasActiveOverlay
            ? "none"
            : "auto"
        }
        focusable={
          !showControls && !isSkipOrCountdownVisible && !hasActiveOverlay
        }
        hasTVPreferredFocus={
          !showControls && !isSkipOrCountdownVisible && !hasActiveOverlay
        }
        onPress={() => {
          togglePlay();
          setShowControls(true);
          setFocusPlayButton(true);
        }}
      />

      {getTechnicalInfo && (
        <TechnicalInfoOverlay
          showControls={showControls}
          visible={showTechnicalInfo ?? false}
          getTechnicalInfo={getTechnicalInfo}
          playMethod={playMethod}
          transcodeReasons={transcodeReasons}
          mediaSource={mediaSource}
          item={item}
          currentAudioIndex={audioIndex}
          currentSubtitleIndex={subtitleIndex}
        />
      )}

      {/* Generic skip card (intro / recap / commercial / preview) */}
      <TVSkipSegmentCard
        show={showSkipButton && !isCountdownActive && !hasActiveOverlay}
        onPress={() => {
          // After the seek lands, showSkipButton flips false and this card
          // unmounts. With controls visible the focus-stealing overlay is
          // disabled, so without an explicit handoff the focus engine is
          // stranded. Prime the play button to receive focus on the next
          // render, when controls are hidden the focus overlay takes over
          // naturally and this is a harmless no-op.
          if (showControls) setFocusPlayButton(true);
          skipActiveSegment();
        }}
        type={activeSegmentType}
        refSetter={setSkipButtonRef}
        controlsVisible={showControls}
        hasTVPreferredFocus={!showControls}
        playButtonRef={showControls ? playButtonRef : null}
      />

      <SegmentSkippedNotice segment={skippedNotice} />

      {/* Skip credits card - show when there's content after credits, OR no next episode */}
      <TVSkipSegmentCard
        show={
          showSkipCreditButton &&
          (hasContentAfterCredits || !nextItem) &&
          !isCountdownActive &&
          !hasActiveOverlay
        }
        onPress={() => {
          // See the intro card above for the focus-handoff rationale.
          if (showControls) setFocusPlayButton(true);
          skipCredit();
        }}
        type='credits'
        refSetter={showSkipButton ? undefined : setSkipButtonRef}
        controlsVisible={showControls}
        hasTVPreferredFocus={!showControls}
        playButtonRef={showControls ? playButtonRef : null}
      />

      {nextItem && (
        <TVNextEpisodeCountdown
          nextItem={nextItem}
          api={api}
          show={isCountdownActive}
          focusable={!hasActiveOverlay}
          refSetter={setCountdownButtonRef}
          isPlaying={isPlaying && !isExiting && !hasActiveOverlay}
          onFinish={handleAutoPlayFinish}
          onPlayNext={handleNextItemButton}
          controlsVisible={showControls}
          hasTVPreferredFocus={!showControls}
          playButtonRef={showControls ? playButtonRef : null}
        />
      )}

      {/* Minimal seek bar - shows only progress bar when seeking while controls hidden */}
      {/* Uses exact same layout as normal controls for alignment */}
      <Animated.View
        style={[styles.minimalSeekBarContainer, minimalSeekBarAnimatedStyle]}
        pointerEvents={showMinimalSeekBar && !showControls ? "auto" : "none"}
      >
        <View
          style={[
            styles.bottomInner,
            {
              paddingRight: Math.max(insets.right, 48),
              paddingLeft: Math.max(insets.left, 48),
              paddingBottom: Math.max(insets.bottom, 24),
            },
          ]}
        >
          <View style={styles.trickplayBubbleContainer}>
            <TVTrickplayBubblePositioned
              trickPlayUrl={trickPlayUrl}
              trickplayInfo={trickplayInfo}
              time={seekBubbleTime}
              progress={effectiveProgress}
              max={max}
              progressBarWidth={progressBarWidth}
              visible={showSeekBubble}
            />
          </View>

          {/* Same padding as TVFocusableProgressBar for alignment */}
          <View style={styles.minimalProgressWrapper}>
            <View
              style={[styles.progressBarContainer, styles.minimalProgressGlow]}
            >
              <View style={styles.minimalProgressTrackWrapper}>
                <View
                  style={[styles.progressTrack, styles.minimalProgressTrack]}
                >
                  <Animated.View
                    style={[
                      styles.cacheProgress,
                      useAnimatedStyle(() => ({
                        width: `${max.value > 0 ? (cacheProgress.value / max.value) * 100 : 0}%`,
                      })),
                    ]}
                  />
                  <Animated.View
                    style={[
                      styles.progressFill,
                      useAnimatedStyle(() => ({
                        width: `${max.value > 0 ? (effectiveProgress.value / max.value) * 100 : 0}%`,
                      })),
                    ]}
                  />
                </View>
                {/* Chapter markers */}
                {chapterPositions.length > 0 && (
                  <View
                    style={styles.minimalChapterMarkersContainer}
                    pointerEvents='none'
                  >
                    {chapterPositions.map((position, index) => (
                      <View
                        key={`minimal-chapter-marker-${index}`}
                        style={[
                          styles.minimalChapterMarker,
                          { left: `${position}%` },
                        ]}
                      />
                    ))}
                  </View>
                )}
              </View>
            </View>
          </View>

          <View style={styles.timeContainer}>
            <Text style={[styles.timeText, { fontSize: typography.body }]}>
              {formatTimeString(currentTime, "ms")}
            </Text>
            {!isLiveTV && (
              <View style={styles.timeRight}>
                <Text style={[styles.timeText, { fontSize: typography.body }]}>
                  -{formatTimeString(remainingTime, "ms")}
                </Text>
                <Text
                  style={[styles.endsAtText, { fontSize: typography.callout }]}
                >
                  {t("player.ends_at", { time: getFinishTime() })}
                </Text>
              </View>
            )}
          </View>
        </View>
      </Animated.View>

      <Animated.View
        style={[
          styles.topContainer,
          topAnimatedStyle,
          hasActiveOverlay && styles.chromeHidden,
          {
            paddingTop: Math.max(insets.top, scaleSize(22)),
            paddingLeft: horizontalEdge,
            paddingRight: horizontalEdge,
          },
        ]}
        onFocus={onChromeFocus}
        onBlur={onChromeBlur}
        pointerEvents={controlsFocusable ? "auto" : "none"}
      >
        <View style={styles.topStatusRow}>
          <Text style={[styles.clockText, { fontSize: typography.callout }]}>
            {clockText}
          </Text>
          <View style={styles.topStatusRight}>
            {playMethodBadge && (
              <Text
                style={[
                  styles.statusBadgeText,
                  { fontSize: typography.callout },
                ]}
              >
                {playMethodBadge}
              </Text>
            )}
            {throughputText && (
              <Text
                style={[
                  styles.statusMetaText,
                  { fontSize: typography.callout },
                ]}
              >
                {throughputText}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.topActionsRow}>
          <TVControlButton
            icon='arrow-back'
            onPress={handleBack}
            size={24}
            focusable={controlsFocusable}
            refSetter={setBackButtonRef}
            nextFocusDown={progressFocus ?? playFocus}
            accessibilityLabel={t("common.close")}
            testID='tv-controls-back'
          />

          <View style={styles.controlButtonsSpacer} />

          {hasTopRightActions && (
            <View style={styles.hillsPillGroup}>
              {onZoomToggle && (
                <TVControlButton
                  icon={isZoomedToFill ? "contract-outline" : "expand-outline"}
                  variant='pill'
                  onPress={() => {
                    onZoomToggle();
                    controlsInteractionRef.current();
                  }}
                  active={isZoomedToFill}
                  focusable={controlsFocusable}
                  nextFocusDown={progressFocus ?? playFocus}
                  accessibilityLabel={t("player.zoom_to_fill")}
                  testID='tv-controls-zoom'
                  size={22}
                />
              )}

              {onBitrateChange && !offline && !isLiveTV && (
                <TVControlButton
                  materialIcon='high-quality'
                  variant='pill'
                  onPress={handleOpenQualitySheet}
                  focusable={controlsFocusable}
                  nextFocusDown={progressFocus ?? playFocus}
                  hasTVPreferredFocus={
                    !isCountdownActive && lastOpenedModal === "quality"
                  }
                  accessibilityLabel={t("item_card.quality")}
                  testID='tv-controls-quality'
                  size={22}
                />
              )}

              {hasMoreMenuItems && (
                <TVControlButton
                  icon='ellipsis-vertical'
                  variant='pill'
                  onPress={handleOpenMoreSheet}
                  active={Boolean(
                    skipIntroOutroBadge ||
                      sleepTimerMinutes !== null ||
                      isZoomedToFill ||
                      showTechnicalInfo,
                  )}
                  focusable={controlsFocusable}
                  nextFocusDown={progressFocus ?? playFocus}
                  hasTVPreferredFocus={
                    !isCountdownActive && lastOpenedModal === "more"
                  }
                  accessibilityLabel={t("player.menu.playback_options")}
                  testID='tv-controls-more'
                  size={22}
                />
              )}
            </View>
          )}
        </View>
        {controlsFocusable && backButtonRef && (
          <TVFocusGuideView
            destinations={[backButtonRef]}
            style={styles.topFocusBridge}
          />
        )}
      </Animated.View>

      <Animated.View
        style={[
          styles.bottomContainer,
          bottomAnimatedStyle,
          hasActiveOverlay && styles.chromeHidden,
        ]}
        onFocus={onChromeFocus}
        onBlur={onChromeBlur}
        pointerEvents={controlsFocusable ? "auto" : "none"}
      >
        <View
          style={[
            styles.bottomInner,
            {
              paddingRight: horizontalEdge,
              paddingLeft: horizontalEdge,
              paddingBottom: Math.max(insets.bottom, scaleSize(24)),
            },
          ]}
          onTouchStart={handleControlsInteraction}
        >
          <View style={styles.metadataHeaderRow}>
            <View style={styles.titleRow}>
              <Text
                style={[styles.titleText, { fontSize: typography.body }]}
                numberOfLines={1}
              >
                {metadataLine}
              </Text>
              {isLiveTV && (
                <View style={styles.liveBadge}>
                  <Text
                    style={[
                      styles.liveBadgeText,
                      { fontSize: typography.callout },
                    ]}
                  >
                    {t("player.live")}
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.metadataRight}>
              {sleepTimerRemainingMinutes !== null && (
                <Text
                  style={[styles.endsAtText, { fontSize: typography.callout }]}
                >
                  {`${sleepTimerRemainingMinutes}m`}
                </Text>
              )}
              {!isLiveTV && maxMs > 0 && (
                <Text
                  style={[styles.endsAtText, { fontSize: typography.callout }]}
                >
                  {t("player.ends_at", { time: getFinishTime() })}
                </Text>
              )}
            </View>
          </View>

          <View style={styles.trickplayBubbleContainer}>
            <TVTrickplayBubblePositioned
              trickPlayUrl={trickPlayUrl}
              trickplayInfo={trickplayInfo}
              time={seekBubbleTime}
              progress={effectiveProgress}
              max={max}
              progressBarWidth={progressBarWidth}
              visible={showSeekBubble}
            />
          </View>

          <View style={styles.scrubberRow}>
            <Text
              style={[styles.inlineTimeText, { fontSize: typography.callout }]}
            >
              {formatPlayerTimestamp(currentTime)}
            </Text>
            <View style={styles.scrubberTrackCell}>
              <TVFocusGuideView trapFocusLeft trapFocusRight>
                <TVFocusableProgressBar
                  progress={effectiveProgress}
                  max={max}
                  cacheProgress={cacheProgress}
                  chapterPositions={chapterPositions}
                  onFocus={() => setIsProgressBarFocused(true)}
                  onBlur={() => setIsProgressBarFocused(false)}
                  refSetter={setProgressBarRef}
                  focusable={controlsFocusable && !isLiveTV}
                  nextFocusUp={promptFocus ?? backFocus}
                  nextFocusDown={playFocus}
                  hasTVPreferredFocus={false}
                />
              </TVFocusGuideView>
            </View>
            {!isLiveTV && (
              <Text
                style={[
                  styles.inlineTimeText,
                  styles.inlineTimeRight,
                  { fontSize: typography.callout },
                ]}
              >
                {formatPlayerTimestamp(maxMs)}
              </Text>
            )}
          </View>

          {/* Upward: control buttons → visible skip segment or next episode card */}
          <View style={styles.controlButtonsRow}>
            <View style={styles.hillsPillGroup}>
              <TVControlButton
                icon='play-skip-back'
                nextFocusUp={nextFocusUp}
                variant='pill'
                onPress={handlePreviousItem}
                disabled={!previousItem}
                size={22}
                focusable={controlsFocusable}
              />
              {hasChapters && (
                <TVControlButton
                  icon='play-back'
                  nextFocusUp={nextFocusUp}
                  variant='pill'
                  onPress={goToPreviousChapter}
                  disabled={!hasPreviousChapter}
                  size={20}
                  focusable={controlsFocusable}
                />
              )}
              <TVControlButton
                icon={isPlaying ? "pause" : "play"}
                nextFocusUp={nextFocusUp}
                variant='pill'
                onPress={handlePlayPauseButton}
                size={26}
                refSetter={setPlayButtonRef}
                focusable={controlsFocusable}
                hasTVPreferredFocus={
                  !isCountdownActive &&
                  focusPlayButton &&
                  lastOpenedModal === null
                }
              />
              {hasChapters && (
                <TVControlButton
                  icon='play-forward'
                  nextFocusUp={nextFocusUp}
                  variant='pill'
                  onPress={goToNextChapter}
                  disabled={!hasNextChapter}
                  size={20}
                  focusable={controlsFocusable}
                />
              )}
              <TVControlButton
                icon='play-skip-forward'
                nextFocusUp={nextFocusUp}
                variant='pill'
                onPress={handleNextItemButton}
                disabled={!nextItem}
                size={22}
                focusable={controlsFocusable}
              />
              {onToggleMute && (
                <TVControlButton
                  icon={isMuted ? "volume-off" : "volume-medium"}
                  nextFocusUp={nextFocusUp}
                  variant='pill'
                  onPress={handleToggleMuteButton}
                  size={22}
                  focusable={controlsFocusable}
                />
              )}
            </View>

            <View style={styles.controlButtonsSpacer} />

            <View style={styles.hillsPillGroup}>
              {hasSeriesEpisodes && (
                <TVControlButton
                  icon='list'
                  nextFocusUp={nextFocusUp}
                  variant='pill'
                  onPress={handleOpenEpisodesOverlay}
                  focusable={controlsFocusable}
                  hasTVPreferredFocus={
                    !isCountdownActive && lastOpenedModal === "episodes"
                  }
                  accessibilityLabel={t("common.episodes")}
                  testID='tv-controls-episodes'
                  size={22}
                />
              )}

              {hasChapters && (
                <TVControlButton
                  icon='bookmarks-outline'
                  nextFocusUp={nextFocusUp}
                  variant='pill'
                  onPress={handleOpenChaptersSheet}
                  focusable={controlsFocusable}
                  hasTVPreferredFocus={
                    !isCountdownActive && lastOpenedModal === "chapters"
                  }
                  accessibilityLabel={t("chapters.title")}
                  testID='tv-controls-chapters'
                  size={22}
                />
              )}

              {(audioOptions.length > 0 || hasAudioTools) && (
                <TVControlButton
                  icon='musical-notes-outline'
                  nextFocusUp={nextFocusUp}
                  variant='pill'
                  onPress={handleOpenAudioSheet}
                  focusable={controlsFocusable}
                  hasTVPreferredFocus={
                    !isCountdownActive && lastOpenedModal === "audio"
                  }
                  accessibilityLabel={t("item_card.audio")}
                  testID='tv-controls-audio'
                  size={22}
                />
              )}

              <TVControlButton
                materialIcon='closed-caption'
                nextFocusUp={nextFocusUp}
                variant='pill'
                onPress={handleOpenSubtitleSheet}
                focusable={controlsFocusable}
                hasTVPreferredFocus={
                  !isCountdownActive && lastOpenedModal === "subtitle"
                }
                accessibilityLabel={t("player.menu.subtitles")}
                testID='tv-controls-subtitles'
                size={22}
              />

              {setPlaybackSpeed && (
                <TVControlButton
                  icon='timer-outline'
                  nextFocusUp={nextFocusUp}
                  variant='pill'
                  onPress={handleOpenSpeedSheet}
                  active={Math.abs(playbackSpeed - 1) >= 0.01}
                  focusable={controlsFocusable}
                  hasTVPreferredFocus={
                    !isCountdownActive && lastOpenedModal === "speed"
                  }
                  accessibilityLabel={t("playback_speed.title")}
                  testID='tv-controls-speed'
                  size={22}
                />
              )}
            </View>
          </View>
        </View>
      </Animated.View>

      {optionPanel && (
        <TVOptionPanel
          key={optionPanel.id}
          modalState={optionPanel.state}
          onClose={() => setOptionPanel(null)}
          inline
        />
      )}
      {subtitlePanel && (
        <TVSubtitlePanel
          modalState={subtitlePanel}
          onClose={() => showSubtitleModal(null)}
          onTracksChange={(subtitleTracks) => {
            showSubtitleModal((current) =>
              current ? { ...current, subtitleTracks } : null,
            );
          }}
          inline
        />
      )}
      {showEpisodeShelf && hasSeriesEpisodes && (
        <TVEpisodeShelfOverlay
          key={item.Id}
          item={item}
          onClose={handleCloseEpisodesOverlay}
          onSelectEpisode={handleSelectEpisode}
        />
      )}

      {showSkipIntroOutro && canConfigureSkipIntroOutro && (
        <TVSkipIntroOutroOverlay
          item={item}
          currentTimeSec={currentTime / 1000}
          durationSec={maxMs / 1000}
          onClose={handleCloseSkipIntroOutro}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  controlsContainer: {
    ...StyleSheet.absoluteFill,
  },
  scrimsLayer: {
    ...StyleSheet.absoluteFill,
    flexDirection: "column",
  },
  topScrim: {
    width: "100%",
    height: scaleSize(160),
  },
  scrimSpacer: {
    flex: 1,
  },
  bottomScrim: {
    width: "100%",
    height: scaleSize(220),
  },
  topContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    gap: scaleSize(8),
  },
  topStatusRow: {
    width: "100%",
    minHeight: scaleSize(24),
    justifyContent: "center",
    alignItems: "center",
  },
  clockText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontWeight: "600",
  },
  topStatusRight: {
    position: "absolute",
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: scaleSize(10),
  },
  statusBadgeText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontWeight: "700",
    opacity: 0.9,
  },
  statusMetaText: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontWeight: "500",
  },
  topActionsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  hillsPillGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: scaleSize(4),
    paddingHorizontal: scaleSize(6),
    paddingVertical: scaleSize(5),
    borderRadius: scaleSize(999),
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: 1,
    borderColor: PLAYER_THEME.BORDER,
  },
  focusStealingOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1,
  },
  bottomContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  bottomInner: {
    flexDirection: "column",
    gap: scaleSize(8),
  },
  metadataHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: scaleSize(16),
  },
  titleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  metadataRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: scaleSize(12),
  },
  titleText: {
    flexShrink: 1,
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontWeight: "600",
  },
  scrubberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: scaleSize(14),
  },
  scrubberTrackCell: {
    flex: 1,
  },
  inlineTimeText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontWeight: "500",
    minWidth: scaleSize(76),
  },
  inlineTimeRight: {
    textAlign: "right",
    color: PLAYER_THEME.TEXT_SECONDARY,
  },
  liveBadge: {
    backgroundColor: "#EF4444",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
  },
  liveBadgeText: {
    color: "#FFF",
    fontWeight: "bold",
  },
  controlButtonsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: scaleSize(12),
    paddingVertical: scaleSize(4),
  },
  controlButtonsSpacer: {
    flex: 1,
  },
  trickplayBubbleContainer: {
    position: "absolute",
    bottom: 250,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  trickplayBubblePositioned: {
    position: "absolute",
    bottom: 0,
  },
  chromeHidden: {
    display: "none",
  },
  topFocusBridge: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
  },
  progressBarContainer: {
    height: TV_SEEKBAR_HEIGHT,
    justifyContent: "center",
    marginBottom: 8,
  },
  progressTrack: {
    height: TV_SEEKBAR_HEIGHT,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 8,
    overflow: "hidden",
  },
  cacheProgress: {
    position: "absolute",
    top: 0,
    left: 0,
    height: "100%",
    backgroundColor: "rgba(255,255,255,0.3)",
    borderRadius: 8,
  },
  progressFill: {
    position: "absolute",
    top: 0,
    left: 0,
    height: "100%",
    backgroundColor: HillsTheme.accentSolid,
    borderRadius: 8,
  },
  timeContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
  },
  timeText: {
    color: HillsTheme.textSecondary,
  },
  timeRight: {
    flexDirection: "column",
    alignItems: "flex-end",
  },
  endsAtText: {
    color: HillsTheme.textMuted,
    marginTop: 2,
  },
  // Minimal seek bar styles
  minimalSeekBarContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 5,
  },
  minimalProgressWrapper: {
    // Match TVFocusableProgressBar padding for alignment
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  minimalProgressGlow: {
    // Same glow effect and scale as focused TVFocusableProgressBar
    shadowColor: "#fff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    transform: [{ scale: 1.02 }],
  },
  minimalProgressTrack: {
    // Brighter track like focused state
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  minimalProgressTrackWrapper: {
    position: "relative",
    height: TV_SEEKBAR_HEIGHT,
  },
  minimalChapterMarkersContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  minimalChapterMarker: {
    position: "absolute",
    width: 2,
    height: TV_SEEKBAR_HEIGHT + 5,
    bottom: 0,
    backgroundColor: "rgba(255, 255, 255, 0.6)",
    borderRadius: 1,
    transform: [{ translateX: -1 }],
  },
});
