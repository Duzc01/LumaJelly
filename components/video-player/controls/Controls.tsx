import { Ionicons } from "@expo/vector-icons";
import { Api } from "@jellyfin/sdk";
import type {
  BaseItemDto,
  MediaSourceInfo,
} from "@jellyfin/sdk/lib/generated-client";
import { useKeyEventListener } from "expo-key-event";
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
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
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
import ContinueWatchingOverlay from "@/components/video-player/controls/ContinueWatchingOverlay";
import { NEXT_EPISODE_COUNTDOWN_MS } from "@/constants/Playback";
import useRouter from "@/hooks/useAppRouter";
import { useControlsSafeAreaInsets } from "@/hooks/useControlsSafeAreaInsets";
import { useHaptic } from "@/hooks/useHaptic";
import { useMediaSegments } from "@/hooks/useMediaSegments";
import { usePlaybackManager } from "@/hooks/usePlaybackManager";
import { useServerVersion } from "@/hooks/useServerVersion";
import { useTrickplay } from "@/hooks/useTrickplay";
import type { TechnicalInfo } from "@/modules/mpv-player";
import { useDownload } from "@/providers/DownloadProvider";
import { DownloadedItem } from "@/providers/Downloads/types";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import { useSettings } from "@/utils/atoms/settings";
import { hasChapterMarkers } from "@/utils/chapters";
import { stashDirectPlayerItem } from "@/utils/directPlayer/pendingInitialItem";
import { routeTrackSelection } from "@/utils/directPlayer/routeTrackIndexes";
import { resolveStartTicks } from "@/utils/directPlayer/sessionPosition";
import { recordedTracks } from "@/utils/downloads/recordedTracks";
import {
  getAdjacentStartTicks,
  getDefaultPlaySettings,
} from "@/utils/jellyfin/getDefaultPlaySettings";
import { getItemImageUrl } from "@/utils/jellyfin/image/getItemImageUrl";
import { getPlayingRunTimeTicks } from "@/utils/jellyfin/mediaSourceVersion";
import { SEGMENT_SKIP_KEY, useSegments } from "@/utils/segments";
import {
  mergeSegmentsWithManualSkip,
  useSkipIntroOutroConfig,
} from "@/utils/seriesSkipIntroOutro";
import {
  decideStillWatchingOnce,
  isStillWatchingDueAtEnd,
  markStillWatchingInput,
  peekStillWatchingDecision,
  previewStillWatchingDecision,
  recordStillWatchingAutoplay,
  releaseStillWatchingDecision,
  resetStillWatchingSession,
} from "@/utils/stillWatching";
import { ticksToMs } from "@/utils/time";
import { BottomControls } from "./BottomControls";
import { CenterControls } from "./CenterControls";
import {
  CONTROLS_CONSTANTS,
  PLAYER_PILL,
  PLAYER_THEME,
  resolveHorizontalEdgeInset,
} from "./constants";
import { usePlayerContext } from "./contexts/PlayerContext";
import { AndroidSubtitleScaleOverlay } from "./dropdown/DropdownView";
import { EpisodeList } from "./EpisodeList";
import { GestureOverlay } from "./GestureOverlay";
import { HeaderControls } from "./HeaderControls";
import { useChapterNavigation } from "./hooks/useChapterNavigation";
import { useRemoteControl } from "./hooks/useRemoteControl";
import { useVideoNavigation } from "./hooks/useVideoNavigation";
import { useVideoSlider } from "./hooks/useVideoSlider";
import { useVideoTime } from "./hooks/useVideoTime";
import { SegmentSkippedNotice } from "./SegmentSkippedNotice";
import { SkipIntroOutroPanel } from "./SkipIntroOutroPanel";
import { SkipSegmentOverlay } from "./SkipSegmentOverlay";
import { SubtitleSearchPanel } from "./SubtitleSearchPanel";
import { TechnicalInfoOverlay } from "./TechnicalInfoOverlay";
import { useControlsTimeout } from "./useControlsTimeout";
import { PlaybackSpeedScope } from "./utils/playback-speed-settings";
import { type AspectRatio } from "./VideoScalingModeSelector";

interface Props {
  item: BaseItemDto;
  isPlaying: boolean;
  isSeeking: SharedValue<boolean>;
  cacheProgress: SharedValue<number>;
  progress: SharedValue<number>;
  isBuffering: boolean;
  showControls: boolean;
  enableTrickplay?: boolean;
  togglePlay: () => void;
  setShowControls: (shown: boolean) => void;
  mediaSource?: MediaSourceInfo | null;
  seek: (ticks: number) => void;
  startPictureInPicture?: () => Promise<void>;
  onOpenCast?: () => void;
  castConnected?: boolean;
  castConnecting?: boolean;
  castDeviceName?: string | null;
  play: () => void;
  pause: () => void;
  aspectRatio?: AspectRatio;
  isZoomedToFill?: boolean;
  onZoomToggle?: () => void;
  api?: Api | null;
  downloadedFiles?: DownloadedItem[];
  onManualOrientationChange?: () => void;
  // Playback speed props
  playbackSpeed?: number;
  setPlaybackSpeed?: (speed: number, scope: PlaybackSpeedScope) => void;
  subtitleDelay?: number;
  onSubtitleDelayChange?: (seconds: number) => void;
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
  onSubtitleDownloaded?: (result: {
    type: "server" | "local";
    path?: string;
  }) => Promise<void> | void;
  onHoldSpeedStart?: () => void;
  onHoldSpeedEnd?: () => void;
  // Technical info props
  showTechnicalInfo?: boolean;
  onToggleTechnicalInfo?: () => void;
  getTechnicalInfo?: () => Promise<TechnicalInfo>;
  playMethod?: "DirectPlay" | "DirectStream" | "Transcode";
  transcodeReasons?: string[];
  onBitrateChange?: (bitrate: string) => void;
  playbackEnded?: boolean;
  /** False while a newly loaded/switched stream has not started playing yet. */
  isPlaybackReady?: boolean;
}

const CONTROLS_ANIMATION_CONFIG = {
  duration: 300,
  easing: Easing.out(Easing.quad),
};

// Shares its duration with the scrim dim in GestureOverlay so both halves
// of the speed boost dim together
const HOLD_SPEED_DIM_CONFIG = {
  duration: CONTROLS_CONSTANTS.HOLD_SPEED_DIM_DURATION,
  easing: Easing.out(Easing.quad),
};

export const Controls: FC<Props> = ({
  item,
  seek,
  startPictureInPicture,
  onOpenCast,
  castConnected = false,
  castConnecting = false,
  castDeviceName = null,
  play,
  pause,
  togglePlay,
  isPlaying,
  isSeeking,
  progress,
  isBuffering,
  cacheProgress,
  showControls,
  setShowControls,
  mediaSource,
  aspectRatio = "default",
  isZoomedToFill = false,
  onZoomToggle,
  api = null,
  downloadedFiles = undefined,
  onManualOrientationChange,
  onBitrateChange,
  playbackSpeed = 1.0,
  setPlaybackSpeed,
  subtitleDelay = 0,
  onSubtitleDelayChange,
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
  onSubtitleDownloaded,
  onHoldSpeedStart,
  onHoldSpeedEnd,
  showTechnicalInfo = false,
  onToggleTechnicalInfo,
  getTechnicalInfo,
  playMethod,
  transcodeReasons,
  playbackEnded = false,
  isPlaybackReady = true,
}) => {
  const offline = useOfflineMode();
  const atomApi = useAtomValue(apiAtom);
  const resolvedApi = api ?? atomApi;
  const user = useAtomValue(userAtom);
  const { downloadedItem } = usePlayerContext();
  const { getDownloadedItemById } = useDownload();
  const { settings } = useSettings();
  // Decides where a matched alternate version starts, see
  // getAdjacentStartTicks. Whatever is cached will do: a server does not go
  // back a major version.
  const serverVersion = useServerVersion({
    staleTime: Number.POSITIVE_INFINITY,
  });
  const router = useRouter();
  const lightHapticFeedback = useHaptic("light");

  const [episodeView, setEpisodeView] = useState(false);
  const [skipIntroOutroView, setSkipIntroOutroView] = useState(false);
  const [showAudioSlider, setShowAudioSlider] = useState(false);
  const [showSubtitleScale, setShowSubtitleScale] = useState(false);
  const [showSubtitleSearch, setShowSubtitleSearch] = useState(false);
  const [controlsLocked, setControlsLocked] = useState(false);
  const [unlockRevealed, setUnlockRevealed] = useState(false);
  const unlockHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useControlsSafeAreaInsets();
  // The "Still watching?" prompt itself waits for the end, so it never covers a video that is
  // still playing.
  const [stillWatchingVisible, setStillWatchingVisible] = useState(false);
  const [countdownCanceled, setCountdownCanceled] = useState(false);

  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const { previousItem, nextItem } = usePlaybackManager({
    item,
    isOffline: offline,
  });

  const {
    trickPlayUrl,
    calculateTrickplayUrl,
    trickplayInfo,
    prefetchAllTrickplayImages,
  } = useTrickplay(item, mediaSource?.Id);

  const min = useSharedValue(0);
  // Regular value for use during render (avoids Reanimated warning)
  // The playing version's runtime: seek limit, remaining time, countdown.
  const maxMs = ticksToMs(getPlayingRunTimeTicks(item, mediaSource));
  const max = useSharedValue(maxMs);

  // Animation values for controls
  const controlsOpacity = useSharedValue(showControls ? 1 : 0);
  const headerTranslateY = useSharedValue(showControls ? 0 : -50);
  const bottomTranslateY = useSharedValue(showControls ? 0 : 50);

  useEffect(() => {
    prefetchAllTrickplayImages();
  }, [prefetchAllTrickplayImages]);

  // Animate controls visibility
  useEffect(() => {
    controlsOpacity.value = withTiming(
      showControls ? 1 : 0,
      CONTROLS_ANIMATION_CONFIG,
    );
    headerTranslateY.value = withTiming(
      showControls ? 0 : -10,
      CONTROLS_ANIMATION_CONFIG,
    );
    bottomTranslateY.value = withTiming(
      showControls ? 0 : 10,
      CONTROLS_ANIMATION_CONFIG,
    );
  }, [showControls, controlsOpacity, headerTranslateY, bottomTranslateY]);

  // Dim the controls while a speed boost is held so the video stays readable
  const handleHoldSpeedStart = useCallback(() => {
    if (showControls) {
      controlsOpacity.value = withTiming(
        CONTROLS_CONSTANTS.HOLD_SPEED_DIM_OPACITY,
        HOLD_SPEED_DIM_CONFIG,
      );
    }
    onHoldSpeedStart?.();
  }, [showControls, controlsOpacity, onHoldSpeedStart]);

  const handleHoldSpeedEnd = useCallback(() => {
    if (showControls) {
      controlsOpacity.value = withTiming(1, HOLD_SPEED_DIM_CONFIG);
    }
    onHoldSpeedEnd?.();
  }, [showControls, controlsOpacity, onHoldSpeedEnd]);

  const horizontalScrubOriginMsRef = useRef(0);
  const horizontalScrubWasPlayingRef = useRef(false);

  const handleHorizontalScrubStart = useCallback(() => {
    horizontalScrubOriginMsRef.current = progress.value;
    horizontalScrubWasPlayingRef.current = isPlaying;
    isSeeking.value = true;
  }, [progress, isPlaying, isSeeking]);

  const handleHorizontalScrubMove = useCallback(
    (targetMs: number) => {
      progress.value = Math.max(0, targetMs);
    },
    [progress],
  );

  const handleHorizontalScrubEnd = useCallback(
    (targetMs: number) => {
      const seekValue = Math.max(0, Math.floor(targetMs));
      isSeeking.value = false;
      progress.value = seekValue;
      seek(seekValue);
      if (horizontalScrubWasPlayingRef.current) {
        play();
      }
    },
    [isSeeking, progress, seek, play],
  );

  const handleHorizontalScrubCancel = useCallback(() => {
    isSeeking.value = false;
    progress.value = horizontalScrubOriginMsRef.current;
  }, [isSeeking, progress]);

  // Top edge of the rendered video, so overlays sit inside the frame
  // instead of in the letterbox bars
  const videoTopOffset = useMemo(() => {
    if (isZoomedToFill) return 0;
    const videoStream = mediaSource?.MediaStreams?.find(
      (s) => s.Type === "Video",
    );
    if (!videoStream?.Width || !videoStream?.Height) return 0;
    const videoAspect = videoStream.Width / videoStream.Height;
    const screenAspect = windowWidth / windowHeight;
    if (screenAspect >= videoAspect) return 0;
    return (windowHeight - windowWidth / videoAspect) / 2;
  }, [isZoomedToFill, mediaSource, windowWidth, windowHeight]);

  // Keep static layout/stacking in StyleSheet (never inside useAnimatedStyle):
  // on Android Fabric, Reanimated animated styles do not reliably reorder hit-test
  // zIndex across overlapping siblings.
  const headerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: controlsOpacity.value,
    transform: [{ translateY: headerTranslateY.value }],
  }));

  const scrimAnimatedStyle = useAnimatedStyle(() => ({
    opacity: controlsOpacity.value,
  }));

  const centerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: controlsOpacity.value,
  }));

  const bottomAnimatedStyle = useAnimatedStyle(() => ({
    opacity: controlsOpacity.value,
    transform: [{ translateY: bottomTranslateY.value }],
  }));

  // Initialize progress values - MPV uses milliseconds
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

  // Navigation hooks
  const {
    handleSeekBackward,
    handleSeekForward,
    handleSkipBackward,
    handleSkipForward,
  } = useVideoNavigation({
    progress,
    isPlaying,
    seek,
    play,
  });

  useKeyEventListener((e) => {
    if (e?.eventType !== "press") return;
    markStillWatchingInput();
    // Nothing may resume playback under the prompt but its own answer.
    if (
      episodeView ||
      skipIntroOutroView ||
      showAudioSlider ||
      stillWatchingVisible
    )
      return;
    const key = e.key;

    if (key === " " || key === "Spacebar" || key === "Space") {
      togglePlay();
    } else if (!Platform.isTV && key === "ArrowLeft") {
      // Exclude TV platforms to prevent conflicts with the remote control,
      // which uses the same arrow keys for directional UI navigation.
      handleSkipBackward();
    } else if (!Platform.isTV && key === "ArrowRight") {
      handleSkipForward();
    }
  });

  // Time management hook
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
  } = useChapterNavigation({
    chapters: item.Chapters,
    progress,
    maxMs,
    seek,
  });

  const revealUnlockPill = useCallback(() => {
    setUnlockRevealed(true);
    if (unlockHideTimerRef.current) clearTimeout(unlockHideTimerRef.current);
    unlockHideTimerRef.current = setTimeout(() => {
      setUnlockRevealed(false);
    }, 3000);
  }, []);

  const lockControls = useCallback(() => {
    lightHapticFeedback();
    setControlsLocked(true);
    setShowControls(false);
    revealUnlockPill();
  }, [lightHapticFeedback, revealUnlockPill, setShowControls]);

  const unlockControls = useCallback(() => {
    lightHapticFeedback();
    if (unlockHideTimerRef.current) clearTimeout(unlockHideTimerRef.current);
    setControlsLocked(false);
    setUnlockRevealed(false);
    setShowControls(true);
  }, [lightHapticFeedback, setShowControls]);

  useEffect(
    () => () => {
      if (unlockHideTimerRef.current) clearTimeout(unlockHideTimerRef.current);
    },
    [],
  );

  const toggleControls = useCallback(() => {
    if (controlsLocked) {
      revealUnlockPill();
      return;
    }
    if (showControls) {
      setShowAudioSlider(false);
      setShowControls(false);
    } else {
      setShowControls(true);
    }
  }, [controlsLocked, revealUnlockPill, showControls, setShowControls]);

  // Remote control hook
  const {
    remoteScrubProgress,
    isRemoteScrubbing,
    showRemoteBubble,
    isSliding: isRemoteSliding,
    time: remoteTime,
  } = useRemoteControl({
    progress,
    min,
    max,
    showControls,
    isPlaying,
    seek,
    play,
    togglePlay,
    toggleControls,
    calculateTrickplayUrl,
    handleSeekForward,
    handleSeekBackward,
  });

  // Slider hook
  const {
    isSliding,
    time,
    handleSliderStart,
    handleTouchStart,
    handleTouchEnd,
    handleSliderComplete,
    handleSliderChange,
    seekTo,
  } = useVideoSlider({
    progress,
    isSeeking,
    isPlaying,
    seek,
    play,
    pause,
    calculateTrickplayUrl,
    showControls,
  });

  const effectiveProgress = useSharedValue(0);

  // Recompute progress whenever remote scrubbing is active or when progress significantly changes
  useAnimatedReaction(
    () => ({
      isScrubbing: isRemoteScrubbing.value,
      scrub: remoteScrubProgress.value,
      actual: progress.value,
    }),
    (current, previous) => {
      // Always update if scrubbing state changed or we're currently scrubbing
      if (
        current.isScrubbing !== previous?.isScrubbing ||
        current.isScrubbing
      ) {
        effectiveProgress.value =
          current.isScrubbing && current.scrub != null
            ? current.scrub
            : current.actual;
      } else {
        // When not scrubbing, only update if progress changed significantly (1 second)
        // MPV uses milliseconds
        const progressUnit = CONTROLS_CONSTANTS.PROGRESS_UNIT_MS;
        const progressDiff = Math.abs(current.actual - effectiveProgress.value);
        if (progressDiff >= progressUnit) {
          effectiveProgress.value = current.actual;
        }
      }
    },
    [],
  );

  const { playbackPosition, bitrateValue, subtitleIndex, audioIndex } =
    useLocalSearchParams<{
      playbackPosition: string;
      bitrateValue: string;
      audioIndex: string;
      subtitleIndex: string;
    }>();
  // Read when the item changes only: the player rewrites the param as it goes.
  const playbackPositionRef = useRef(playbackPosition);
  playbackPositionRef.current = playbackPosition;

  // Fetch all segments for the current item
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

  // Unified segment orchestration (identical mechanism on mobile and TV):
  // overlap priority + a single auto-skip driver live in the shared hook.
  const {
    activeSegment,
    skipActiveSegment: onSkipSegment,
    showSkipButton: showSkipSegmentButton,
    isOutroActive: showSkipOutroButton,
    skipOutro: onSkipOutro,
    hasContentAfterCredits,
    skippedNotice,
  } = useMediaSegments({
    segments: mergedSkip.segments,
    currentTime,
    maxMs,
    seek,
    play,
    isPlaying,
    isBuffering,
    introSkipModeOverride: mergedSkip.introSkipModeOverride,
    outroSkipModeOverride: mergedSkip.outroSkipModeOverride,
  });

  const { t } = useTranslation();
  const skipIntroOutroBadge = hasActiveManualSkipConfig
    ? manualSkipConfig.skipMode === "auto"
      ? t("player.skip_intro_outro.status_auto")
      : t("player.skip_intro_outro.status_on")
    : undefined;
  const skipSegmentButtonText = t(
    SEGMENT_SKIP_KEY[activeSegment?.type ?? "Intro"],
  );
  const skipOutroButtonText = t(SEGMENT_SKIP_KEY.Outro);

  // Same gate as the bookmark icon in BottomControls, so the skip overlay
  // only shifts left when the icon is actually shown.
  const showsChapterIcon = useMemo(
    () => hasChapterMarkers(item.Chapters, maxMs),
    [item.Chapters, maxMs],
  );

  const autoPlayWanted = !!nextItem && settings.autoPlayNextEpisode !== false;
  const inCountdownWindow =
    isPlaybackReady &&
    maxMs > 0 &&
    currentTime > 0 &&
    remainingTime < NEXT_EPISODE_COUNTDOWN_MS;

  // Autoplay would run at EOF but the session is long enough to ask "Still
  // watching?" there instead, with playback paused — mirroring the native
  // player's stillWatchingRequired flow.
  //
  // An autoplay records the episode synchronously while currentTime and
  // remainingTime still hold the outgoing episode's near-zero values (the
  // next item loads async), so "at EOF" alone would fire the prompt over the
  // incoming episode. Only a progress tick from mid-playback of the episode
  // itself arms the trigger, and every navigation disarms it.
  const stillWatchingArmedRef = useRef(false);
  // Decided once the credits or the countdown window start, so time passing
  // can't swap Skip Credits, the countdown and the prompt around under the
  // viewer; an input can only cancel a due prompt, as the idle rule needs. The decision lives
  // with the session, not this component, so a track change that remounts
  // the player keeps it. Taken without the autoplay gate, so a next item that
  // resolves late still gets the prompt.
  const isDueNow = () =>
    isStillWatchingDueAtEnd({
      preset: settings.stillWatchingPreset,
      remainingMs: remainingTime,
      playbackRate: playbackSpeed,
      tracksInput: true,
    });
  const inDecisionWindow = showSkipOutroButton || inCountdownWindow;
  // Armed: a tick from this episode's own playback has been seen, not the 0/0
  // a freshly mounted item starts from. Unarmed, a decision already taken for
  // this episode (before a remount, such as a track change) still holds the
  // countdown back, but nothing is decided or released on placeholder values,
  // and only an armed player shows the prompt.
  const stillWatchingArmed = stillWatchingArmedRef.current;
  // Only read here: React may run a render and throw it away, and the
  // decision is shared with the native player and with the next mount. The
  // effect below takes it, for the render that was kept.
  const stillWatchingDue =
    !inDecisionWindow || !item.Id
      ? false
      : stillWatchingArmed
        ? previewStillWatchingDecision(item.Id, isDueNow)
        : (peekStillWatchingDecision(item.Id) ?? false);
  const stillWatchingRequired = autoPlayWanted && stillWatchingDue;

  // After every render, on purpose: the window, the arming and the inputs
  // that can make a "due" decision stale all move between two of them.
  useEffect(() => {
    if (!stillWatchingArmed || !item.Id) return;
    if (inDecisionWindow) {
      decideStillWatchingOnce(item.Id, isDueNow);
    } else {
      // Leaving the window (a seek back) lets go, so the end is judged again.
      releaseStillWatchingDecision(item.Id);
    }
  });

  // Whether the "Next Episode" countdown can be rendered at all. The Skip
  // Credits button yields to it only when this is true; if autoplay is
  // disabled or the prompt is due, Skip Credits must stay available. A shown
  // prompt keeps it away even after a touch makes the prompt no longer due,
  // or the countdown would auto-advance under an unanswered prompt.
  const willShowNextEpisode =
    isPlaybackReady &&
    autoPlayWanted &&
    !countdownCanceled &&
    !stillWatchingRequired &&
    !stillWatchingVisible;

  // Credits segment metadata (hasContentAfterCredits) can be wrong, so this
  // path only swaps Skip Credits for a manually-tappable Next Episode button
  // — it must never auto-advance on its own.
  const showNextEpisodeFromCredits =
    willShowNextEpisode && showSkipOutroButton && !hasContentAfterCredits;

  // Driven by actual playback position vs. duration, independent of segment
  // metadata, so it's safe to auto-advance from this trigger.
  const showNextEpisodeFromRemainingTime =
    willShowNextEpisode && inCountdownWindow;

  const showNextEpisode =
    showNextEpisodeFromCredits || showNextEpisodeFromRemainingTime;
  // Whether reaching the end of the item may advance on its own. Pausing is
  // not a reason to take that away: the countdown follows the remaining time,
  // which stops moving while playback does.
  const autoAdvanceNextEpisode = showNextEpisodeFromRemainingTime;

  // Reset whenever the item changes. direct-player remounts Controls on an
  // episode switch today, so this mostly covers the mount itself.
  useEffect(() => {
    stillWatchingArmedRef.current = false;
    autoAdvancedItemRef.current = null;
    setStillWatchingVisible(false);
    setCountdownCanceled(false);
  }, [item.Id]);

  useEffect(() => {
    if (stillWatchingVisible || maxMs <= 0) {
      return;
    }
    if (
      currentTime > 0 &&
      remainingTime > CONTROLS_CONSTANTS.STILL_WATCHING_EOF_WINDOW_MS
    ) {
      stillWatchingArmedRef.current = true;
      return;
    }
    if (
      stillWatchingRequired &&
      // Or a real tick (not the 0/0 placeholder) after a remount inside the
      // last moments, where arming can't happen: the known decision held the
      // countdown back, so the prompt must come or the episode just stops.
      (stillWatchingArmedRef.current ||
        (currentTime > 0 &&
          !!item.Id &&
          peekStillWatchingDecision(item.Id) === true)) &&
      remainingTime <= CONTROLS_CONSTANTS.STILL_WATCHING_EOF_WINDOW_MS
    ) {
      setStillWatchingVisible(true);
      pause();
    }
  }, [
    stillWatchingVisible,
    stillWatchingRequired,
    maxMs,
    currentTime,
    remainingTime,
    pause,
    item.Id,
  ]);

  const goToItemCommon = useCallback(
    (item: BaseItemDto) => {
      if (!item || !settings) {
        return;
      }
      stillWatchingArmedRef.current = false;
      lightHapticFeedback();
      // What plays now, as the player and its menus resolve it: a download
      // opens with no track in its route and plays the ones its record names.
      const previousIndexes = routeTrackSelection({
        audioIndex,
        subtitleIndex,
        offline,
        downloaded: downloadedItem?.userData,
      });

      // Offline the next episode plays its own file, which can be another
      // version than the server's first, with the tracks its download recorded.
      const nextDownload =
        offline && item.Id ? getDownloadedItemById(item.Id) : undefined;
      const {
        mediaSource: newMediaSource,
        audioIndex: defaultAudioIndex,
        subtitleIndex: defaultSubtitleIndex,
        carried,
      } = getDefaultPlaySettings(
        nextDownload?.mediaSource
          ? { ...item, MediaSources: [nextDownload.mediaSource] }
          : item,
        settings,
        {
          indexes: previousIndexes,
          source: mediaSource ?? undefined,
          offline,
        },
      );
      // What does not carry over is what the download recorded.
      const recorded = recordedTracks(nextDownload?.userData);
      const nextAudioIndex =
        recorded && !carried?.audio
          ? recorded.audioStreamIndex
          : defaultAudioIndex;
      const nextSubtitleIndex =
        recorded && !carried?.subtitle
          ? recorded.subtitleStreamIndex
          : defaultSubtitleIndex;

      if (!offline && api && user?.Id) {
        stashDirectPlayerItem(api, user.Id, item);
      }

      // Use setParams instead of replace to avoid unmounting/remounting the player,
      // which would create a new MPV native view and crash with "mp_initialize already initialized".
      router.setParams({
        ...(offline && { offline: "true" }),
        itemId: item.Id ?? "",
        audioIndex: nextAudioIndex?.toString() ?? "",
        subtitleIndex: nextSubtitleIndex?.toString() ?? "",
        mediaSourceId: newMediaSource?.Id ?? "",
        bitrateValue: bitrateValue?.toString(),
        playbackPosition:
          getAdjacentStartTicks(
            item,
            newMediaSource,
            offline,
            serverVersion,
          )?.toString() ?? "",
      });
    },
    [
      settings,
      subtitleIndex,
      audioIndex,
      downloadedItem,
      getDownloadedItemById,
      mediaSource,
      bitrateValue,
      router,
      offline,
      serverVersion,
      api,
      user?.Id,
    ],
  );

  // Any navigation the viewer picks is a play they started themselves: a new
  // session, as in jellyfin-web. Autoplay goes through goToItemCommon alone.
  const goToItemByUser = useCallback(
    (target: BaseItemDto) => {
      resetStillWatchingSession();
      goToItemCommon(target);
    },
    [goToItemCommon],
  );

  const goToPreviousItem = useCallback(() => {
    if (!previousItem) {
      return;
    }
    goToItemByUser(previousItem);
  }, [previousItem, goToItemByUser]);

  const goToNextItem = useCallback(
    ({ isAutoPlay }: { isAutoPlay?: boolean }) => {
      if (!nextItem) {
        return;
      }

      // "Continue watching" is a deliberate advance too.
      if (!isAutoPlay) {
        goToItemByUser(nextItem);
        return;
      }

      // A due or unanswered prompt holds autoplay, whoever asks for it; a tap
      // on the shown prompt can make it no longer due.
      if (stillWatchingRequired || stillWatchingVisible) return;
      recordStillWatchingAutoplay();
      goToItemCommon(nextItem);
    },
    [
      nextItem,
      goToItemCommon,
      goToItemByUser,
      stillWatchingRequired,
      stillWatchingVisible,
    ],
  );

  // Add a memoized handler for autoplay next episode
  const autoAdvancedItemRef = useRef<string | null>(null);
  const handleNextEpisodeAutoPlay = useCallback(() => {
    if (item.Id && autoAdvancedItemRef.current === item.Id) {
      return;
    }
    autoAdvancedItemRef.current = item.Id ?? null;
    goToNextItem({ isAutoPlay: true });
  }, [goToNextItem, item.Id]);

  // Native embedded players emit a genuine EOF even when remainingTime stays
  // above the 1s heuristic (metadata duration > file duration, >1x speed,
  // iOS mpv without keep-open, or locked controls hiding the countdown pill).
  useEffect(() => {
    if (!playbackEnded || !item.Id) return;
    if (!autoPlayWanted || countdownCanceled || stillWatchingVisible) return;
    const stillWatchingAtEnd = decideStillWatchingOnce(item.Id, () =>
      isStillWatchingDueAtEnd({
        preset: settings.stillWatchingPreset,
        remainingMs: 0,
        playbackRate: playbackSpeed,
        tracksInput: true,
      }),
    );
    if (stillWatchingAtEnd) {
      setStillWatchingVisible(true);
      pause();
      return;
    }
    handleNextEpisodeAutoPlay();
  }, [
    playbackEnded,
    item.Id,
    autoPlayWanted,
    countdownCanceled,
    stillWatchingVisible,
    settings.stillWatchingPreset,
    playbackSpeed,
    pause,
    handleNextEpisodeAutoPlay,
  ]);

  // Add a memoized handler for manual next episode
  const handleNextEpisodeManual = useCallback(() => {
    goToNextItem({ isAutoPlay: false });
  }, [goToNextItem]);

  const handleNextEpisodeCancel = useCallback(() => {
    setCountdownCanceled(true);
  }, []);

  const nextEpisodePreview = useMemo(() => {
    if (!nextItem) return undefined;
    const epNumber =
      nextItem.ParentIndexNumber !== undefined &&
      nextItem.IndexNumber !== undefined
        ? `S${nextItem.ParentIndexNumber}E${nextItem.IndexNumber}`
        : undefined;
    const subtitle = [nextItem.SeriesName, epNumber]
      .filter(Boolean)
      .join(" · ");
    return {
      title: nextItem.Name ?? undefined,
      subtitle: subtitle || undefined,
      imageUrl:
        getItemImageUrl(resolvedApi, nextItem, "primary", {
          width: 300,
          pixels: true,
        }) ?? undefined,
    };
  }, [resolvedApi, nextItem]);

  const hideControls = useCallback(() => {
    setShowControls(false);
    setShowAudioSlider(false);
  }, [setShowControls]);
  const openSubtitleScale = useCallback(() => setShowSubtitleScale(true), []);
  const closeSubtitleScale = useCallback(() => setShowSubtitleScale(false), []);
  const openSubtitleSearch = useCallback(() => {
    setShowControls(false);
    setShowSubtitleSearch(true);
  }, [setShowControls]);
  const closeSubtitleSearch = useCallback(
    () => setShowSubtitleSearch(false),
    [],
  );

  const { handleControlsInteraction } = useControlsTimeout({
    showControls,
    isSliding: isSliding || isRemoteSliding,
    episodeView,
    onHideControls: hideControls,
    timeout: CONTROLS_CONSTANTS.TIMEOUT,
    disabled:
      !isPlaying ||
      showSubtitleScale ||
      showSubtitleSearch ||
      skipIntroOutroView ||
      controlsLocked,
  });

  const switchOnEpisodeMode = useCallback(() => {
    setSkipIntroOutroView(false);
    setEpisodeView(true);
    if (isPlaying) {
      togglePlay();
    }
  }, [isPlaying, togglePlay]);

  const openSkipIntroOutro = useCallback(() => {
    setEpisodeView(false);
    setShowControls(false);
    setSkipIntroOutroView(true);
  }, [setShowControls]);

  return (
    <View
      style={styles.controlsContainer}
      pointerEvents='box-none'
      // Any touch on the player counts as "still watching": the idle half of
      // the prompt's rule. The capture phase sees every touch before a child
      // claims it, and returning false leaves the touch to that child.
      onStartShouldSetResponderCapture={() => {
        markStillWatchingInput();
        handleControlsInteraction();
        return false;
      }}
    >
      {controlsLocked ? (
        <Pressable style={StyleSheet.absoluteFill} onPress={revealUnlockPill} />
      ) : (
        <GestureOverlay
          showControls={showControls}
          onToggleControls={toggleControls}
          onTogglePlay={togglePlay}
          progress={progress}
          durationMs={item.Type === "TvChannel" ? 0 : maxMs}
          onHorizontalScrubStart={handleHorizontalScrubStart}
          onHorizontalScrubMove={handleHorizontalScrubMove}
          onHorizontalScrubEnd={handleHorizontalScrubEnd}
          onHorizontalScrubCancel={handleHorizontalScrubCancel}
          onHoldSpeedStart={handleHoldSpeedStart}
          onHoldSpeedEnd={handleHoldSpeedEnd}
          isPlaying={isPlaying}
          videoTopOffset={videoTopOffset}
        />
      )}
      {controlsLocked && unlockRevealed && (
        <View
          pointerEvents='box-none'
          style={[
            styles.unlockContainer,
            { left: resolveHorizontalEdgeInset(insets.left) },
          ]}
        >
          <Pressable
            onPress={unlockControls}
            style={({ pressed }) => [
              styles.unlockPill,
              pressed && styles.unlockPillPressed,
            ]}
            accessibilityRole='button'
            accessibilityLabel={t("player.unlock")}
          >
            <Ionicons
              name='lock-closed'
              size={16}
              color={PLAYER_THEME.TEXT_PRIMARY}
            />
            <Text style={styles.unlockText}>{t("player.unlock")}</Text>
          </Pressable>
        </View>
      )}
      {/* Soft Hills-style top and bottom edge gradients when controls show */}
      <Animated.View
        style={[styles.scrimLayer, scrimAnimatedStyle]}
        pointerEvents='none'
      >
        <LinearGradient
          colors={[PLAYER_THEME.SCRIM_TOP, "transparent"]}
          style={styles.topGradient}
        />
        <LinearGradient
          colors={["transparent", PLAYER_THEME.SCRIM_BOTTOM]}
          style={styles.bottomGradient}
        />
      </Animated.View>
      {showSubtitleScale && (
        <AndroidSubtitleScaleOverlay
          visible={showSubtitleScale}
          onClose={closeSubtitleScale}
          onBackgroundPress={hideControls}
        />
      )}
      {!offline &&
        Boolean(api) &&
        onSubtitleDownloaded &&
        showSubtitleSearch && (
          <SubtitleSearchPanel
            visible={showSubtitleSearch}
            item={item}
            mediaSourceId={mediaSource?.Id}
            onClose={closeSubtitleSearch}
            onSubtitleDownloaded={onSubtitleDownloaded}
          />
        )}
      {/* Technical Info Overlay - rendered outside animated views to stay visible */}
      {getTechnicalInfo && (
        <TechnicalInfoOverlay
          showControls={showControls}
          visible={showTechnicalInfo}
          getTechnicalInfo={getTechnicalInfo}
          playMethod={playMethod}
          transcodeReasons={transcodeReasons}
          mediaSource={mediaSource}
          item={item}
        />
      )}
      {/* CenterControls mounts BEFORE HeaderControls and BottomControls and stays
              inset clear of both bar strips so it can never shadow top/bottom touches on Android Fabric. */}
      <Animated.View
        style={[styles.centerLayer, centerAnimatedStyle]}
        pointerEvents={showControls && !controlsLocked ? "box-none" : "none"}
      >
        <CenterControls
          showControls={showControls && !controlsLocked}
          isPlaying={isPlaying}
          isBuffering={isBuffering}
          showAudioSlider={showAudioSlider}
          setShowAudioSlider={setShowAudioSlider}
          togglePlay={togglePlay}
          handleSkipBackward={handleSkipBackward}
          handleSkipForward={handleSkipForward}
          hasChapters={hasChapters}
          hasPreviousChapter={hasPreviousChapter}
          hasNextChapter={hasNextChapter}
          goToPreviousChapter={goToPreviousChapter}
          goToNextChapter={goToNextChapter}
          onLockControls={lockControls}
          playbackSpeed={playbackSpeed}
          setPlaybackSpeed={setPlaybackSpeed}
        />
      </Animated.View>
      <Animated.View
        style={[styles.bottomLayer, bottomAnimatedStyle]}
        pointerEvents={showControls && !controlsLocked ? "auto" : "none"}
      >
        <BottomControls
          item={item}
          chapters={item.Chapters}
          durationMs={maxMs}
          showControls={showControls && !controlsLocked}
          isPlaying={isPlaying}
          togglePlay={togglePlay}
          previousItem={previousItem}
          goToPreviousItem={goToPreviousItem}
          nextItem={nextItem}
          goToNextItem={goToNextItem}
          switchOnEpisodeMode={switchOnEpisodeMode}
          isSliding={isSliding}
          showRemoteBubble={showRemoteBubble}
          currentTime={currentTime}
          remainingTime={remainingTime}
          handleControlsInteraction={handleControlsInteraction}
          min={min}
          max={max}
          effectiveProgress={effectiveProgress}
          cacheProgress={cacheProgress}
          handleSliderStart={handleSliderStart}
          handleSliderComplete={handleSliderComplete}
          handleSliderChange={handleSliderChange}
          handleTouchStart={handleTouchStart}
          handleTouchEnd={handleTouchEnd}
          seekTo={seekTo}
          trickPlayUrl={trickPlayUrl}
          trickplayInfo={trickplayInfo}
          time={isSliding || showRemoteBubble ? time : remoteTime}
          subtitleDelay={subtitleDelay}
          onSubtitleDelayChange={onSubtitleDelayChange}
          onOpenSubtitleScale={openSubtitleScale}
          onOpenSubtitleSearch={
            !offline && api && onSubtitleDownloaded
              ? openSubtitleSearch
              : undefined
          }
          audioDelay={audioDelay}
          onAudioDelayChange={onAudioDelayChange}
          volumeBoostPercent={volumeBoostPercent}
          onVolumeBoostChange={onVolumeBoostChange}
          dialogueBoostEnabled={dialogueBoostEnabled}
          onToggleDialogueBoost={onToggleDialogueBoost}
          monoAudioEnabled={monoAudioEnabled}
          onToggleMonoAudio={onToggleMonoAudio}
          sleepTimerRemainingMinutes={sleepTimerRemainingMinutes}
        />
      </Animated.View>
      <Animated.View
        style={[styles.headerLayer, headerAnimatedStyle]}
        pointerEvents={showControls && !controlsLocked ? "auto" : "none"}
      >
        <HeaderControls
          item={item}
          showControls={showControls && !controlsLocked}
          startPictureInPicture={startPictureInPicture}
          onOpenCast={onOpenCast}
          castConnected={castConnected}
          castConnecting={castConnecting}
          castDeviceName={castDeviceName}
          switchOnEpisodeMode={switchOnEpisodeMode}
          goToPreviousItem={goToPreviousItem}
          goToNextItem={goToNextItem}
          onManualOrientationChange={onManualOrientationChange}
          onBitrateChange={onBitrateChange}
          previousItem={previousItem}
          nextItem={nextItem}
          aspectRatio={aspectRatio}
          isZoomedToFill={isZoomedToFill}
          onZoomToggle={onZoomToggle}
          playbackSpeed={playbackSpeed}
          setPlaybackSpeed={setPlaybackSpeed}
          subtitleDelay={subtitleDelay}
          onSubtitleDelayChange={onSubtitleDelayChange}
          showTechnicalInfo={showTechnicalInfo}
          onToggleTechnicalInfo={onToggleTechnicalInfo}
          onOpenSubtitleScale={openSubtitleScale}
          onOpenSkipIntroOutro={openSkipIntroOutro}
          skipIntroOutroBadge={skipIntroOutroBadge}
          sleepTimerMinutes={sleepTimerMinutes}
          onSetSleepTimer={onSetSleepTimer}
          onCancelSleepTimer={onCancelSleepTimer}
          getTechnicalInfo={getTechnicalInfo}
          fallbackBitrate={mediaSource?.Bitrate}
          playMethod={playMethod}
          onLockControls={lockControls}
          chapters={item.Chapters}
          currentTimeMs={currentTime}
          onSeekToMs={seekTo}
        />
      </Animated.View>
      {/* Skip Intro / Skip Credits float independently of the controls so
              they're visible (and tappable) without summoning the controls. */}
      {!controlsLocked && (
        <SkipSegmentOverlay
          showSkipButton={showSkipSegmentButton}
          skipButtonText={skipSegmentButtonText}
          showSkipCreditButton={showSkipOutroButton}
          skipCreditButtonText={skipOutroButtonText}
          hasContentAfterCredits={hasContentAfterCredits}
          willShowNextEpisode={willShowNextEpisode}
          showNextEpisode={showNextEpisode}
          autoAdvanceNextEpisode={autoAdvanceNextEpisode}
          remainingTime={remainingTime}
          isPlaying={isPlaying}
          itemId={item.Id}
          nextIsEpisode={nextItem?.Type === "Episode"}
          nextTitle={nextEpisodePreview?.title}
          nextSubtitle={nextEpisodePreview?.subtitle}
          nextImageUrl={nextEpisodePreview?.imageUrl}
          skipIntro={onSkipSegment}
          skipCredit={onSkipOutro}
          onNextEpisodeFinish={handleNextEpisodeAutoPlay}
          onNextEpisodePress={handleNextEpisodeManual}
          onNextEpisodeCancel={handleNextEpisodeCancel}
          controlsVisible={showControls}
          hasChapters={showsChapterIcon}
        />
      )}
      <SegmentSkippedNotice segment={skippedNotice} />
      {episodeView && (
        <EpisodeList
          item={item}
          close={() => setEpisodeView(false)}
          goToItem={goToItemByUser}
        />
      )}
      {skipIntroOutroView && (
        <SkipIntroOutroPanel
          item={item}
          currentTimeMs={currentTime}
          durationMs={maxMs}
          onClose={() => setSkipIntroOutroView(false)}
        />
      )}
      {stillWatchingVisible && (
        <ContinueWatchingOverlay goToNextItem={goToNextItem} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  controlsContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  scrimLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2,
  },
  centerLayer: {
    position: "absolute",
    top: 76,
    left: 0,
    right: 0,
    bottom: 112,
    zIndex: 5,
  },
  bottomLayer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    elevation: 20,
  },
  headerLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    elevation: 30,
  },
  topGradient: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 104,
  },
  bottomGradient: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 152,
  },
  unlockContainer: {
    position: "absolute",
    top: "50%",
    transform: [{ translateY: -22 }],
    zIndex: 25,
  },
  unlockPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: PLAYER_PILL.HEIGHT,
    paddingHorizontal: 14,
    borderRadius: PLAYER_PILL.RADIUS,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: PLAYER_PILL.BORDER_WIDTH,
    borderColor: PLAYER_THEME.BORDER,
  },
  unlockPillPressed: {
    backgroundColor: PLAYER_THEME.SURFACE_PRESSED,
    transform: [{ scale: 0.95 }],
  },
  unlockText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: "600",
  },
});
