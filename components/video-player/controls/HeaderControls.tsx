import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import type {
  BaseItemDto,
  ChapterInfo,
} from "@jellyfin/sdk/lib/generated-client";
import { requireOptionalNativeModule } from "expo";
import { type FC, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/common/Text";
import useRouter from "@/hooks/useAppRouter";
import { useControlsSafeAreaInsets } from "@/hooks/useControlsSafeAreaInsets";
import { useHaptic } from "@/hooks/useHaptic";
import { useOrientation } from "@/hooks/useOrientation";
import type { TechnicalInfo } from "@/modules/mpv-player";
import { OrientationLock } from "@/packages/expo-screen-orientation";
import { formatBitrate } from "@/utils/bitrate";
import { setAndroidImmersiveMode } from "@/utils/directPlayer/immersiveMode";
import {
  ICON_SIZES,
  PLAYER_EDGE_INSETS,
  PLAYER_PILL,
  PLAYER_THEME,
  resolveHorizontalEdgeInset,
} from "./constants";
import DropdownView from "./dropdown/DropdownView";
import { QualityQuickPicker } from "./QualityQuickPicker";
import { PlaybackSpeedScope } from "./utils/playback-speed-settings";
import { shouldShowPlayerMenu } from "./utils/shouldShowPlayerMenu";
import { type AspectRatio } from "./VideoScalingModeSelector";
import { ZoomToggle } from "./ZoomToggle";

interface HeaderControlsProps {
  item: BaseItemDto;
  showControls: boolean;
  startPictureInPicture?: () => Promise<void>;
  onOpenCast?: () => void;
  castConnected?: boolean;
  castConnecting?: boolean;
  castDeviceName?: string | null;
  switchOnEpisodeMode: () => void;
  goToPreviousItem: () => void;
  goToNextItem: (options: { isAutoPlay?: boolean }) => void;
  previousItem?: BaseItemDto | null;
  nextItem?: BaseItemDto | null;
  aspectRatio?: AspectRatio;
  isZoomedToFill?: boolean;
  onZoomToggle?: () => void;
  // Playback speed props
  playbackSpeed?: number;
  setPlaybackSpeed?: (speed: number, scope: PlaybackSpeedScope) => void;
  subtitleDelay?: number;
  onSubtitleDelayChange?: (seconds: number) => void;
  // Technical info props
  showTechnicalInfo?: boolean;
  onToggleTechnicalInfo?: () => void;
  onOpenSubtitleScale?: () => void;
  onOpenSkipIntroOutro?: () => void;
  skipIntroOutroBadge?: string;
  sleepTimerMinutes?: number | null;
  onSetSleepTimer?: (minutes: number) => void;
  onCancelSleepTimer?: () => void;
  getTechnicalInfo?: () => Promise<TechnicalInfo>;
  fallbackBitrate?: number | null;
  playMethod?: "DirectPlay" | "DirectStream" | "Transcode";
  onManualOrientationChange?: () => void;
  onBitrateChange?: (bitrate: string) => void;
  onLockControls?: () => void;
  chapters?: ChapterInfo[] | null;
  currentTimeMs?: number;
  onSeekToMs?: (ms: number) => void;
}

const formatClock = () =>
  new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

const formatThroughput = (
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

export const HeaderControls: FC<HeaderControlsProps> = ({
  item,
  showControls,
  startPictureInPicture,
  onOpenCast,
  castConnected = false,
  castConnecting = false,
  castDeviceName = null,
  switchOnEpisodeMode: _switchOnEpisodeMode,
  goToPreviousItem: _goToPreviousItem,
  goToNextItem: _goToNextItem,
  previousItem: _previousItem,
  nextItem: _nextItem,
  aspectRatio: _aspectRatio = "default",
  isZoomedToFill = false,
  onZoomToggle,
  playbackSpeed: _playbackSpeed = 1.0,
  setPlaybackSpeed: _setPlaybackSpeed,
  subtitleDelay = 0,
  onSubtitleDelayChange: _onSubtitleDelayChange,
  showTechnicalInfo = false,
  onToggleTechnicalInfo,
  onOpenSubtitleScale: _onOpenSubtitleScale,
  onOpenSkipIntroOutro,
  skipIntroOutroBadge,
  sleepTimerMinutes = null,
  onSetSleepTimer,
  onCancelSleepTimer,
  getTechnicalInfo,
  fallbackBitrate,
  playMethod,
  onManualOrientationChange,
  onBitrateChange,
  onLockControls: _onLockControls,
  chapters: _chapters,
  currentTimeMs: _currentTimeMs = 0,
  onSeekToMs: _onSeekToMs,
}) => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useControlsSafeAreaInsets();
  const lightHapticFeedback = useHaptic("light");
  const { orientation, lockOrientation } = useOrientation();
  const [isTogglingOrientation, setIsTogglingOrientation] = useState(false);
  const [clock, setClock] = useState(formatClock);
  const [battery, setBattery] = useState<{
    percent: number;
    isCharging: boolean;
  } | null>(null);
  const [throughputText, setThroughputText] = useState<string | null>(() =>
    formatThroughput(null, fallbackBitrate),
  );

  useEffect(() => {
    if (!showControls) return;
    const readBattery = () => {
      try {
        const mpv = requireOptionalNativeModule<{
          getBatteryStatus?: () => {
            percent: number;
            isCharging: boolean;
          } | null;
        }>("MpvPlayer");
        const next =
          typeof mpv?.getBatteryStatus === "function"
            ? (mpv.getBatteryStatus() ?? null)
            : null;
        setBattery(next);
      } catch {
        setBattery(null);
      }
    };
    setClock(formatClock());
    readBattery();
    const interval = setInterval(() => {
      setClock(formatClock());
      readBattery();
    }, 15_000);
    return () => clearInterval(interval);
  }, [showControls]);

  useEffect(() => {
    if (!showControls) return;
    if (!getTechnicalInfo) {
      setThroughputText(formatThroughput(null, fallbackBitrate));
      return;
    }
    let cancelled = false;
    const poll = () => {
      getTechnicalInfo()
        .then((info) => {
          if (!cancelled) {
            setThroughputText(formatThroughput(info, fallbackBitrate));
          }
        })
        .catch(() => {});
    };
    poll();
    const interval = setInterval(poll, 2_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [showControls, getTechnicalInfo, fallbackBitrate]);

  const onClose = async () => {
    lightHapticFeedback();
    router.back();
  };

  const toggleOrientation = useCallback(async () => {
    if (isTogglingOrientation) return;

    setIsTogglingOrientation(true);
    lightHapticFeedback();

    try {
      const isPortrait =
        orientation === OrientationLock.PORTRAIT_UP ||
        orientation === OrientationLock.PORTRAIT_DOWN;

      onManualOrientationChange?.();
      await lockOrientation(
        isPortrait ? OrientationLock.LANDSCAPE : OrientationLock.PORTRAIT_UP,
      );
      setAndroidImmersiveMode(true);
    } finally {
      setIsTogglingOrientation(false);
    }
  }, [
    orientation,
    lockOrientation,
    isTogglingOrientation,
    lightHapticFeedback,
    onManualOrientationChange,
  ]);

  const safeTop = Math.max(insets.top, PLAYER_EDGE_INSETS.TOP_MIN);
  const edgeLeft = resolveHorizontalEdgeInset(insets.left);
  const edgeRight = resolveHorizontalEdgeInset(insets.right);
  const showMoreMenu = shouldShowPlayerMenu({ isTV: Platform.isTV });
  const showRotateButton = !Platform.isTV && Platform.OS === "android";

  return (
    <View
      style={{
        paddingTop: safeTop,
        paddingBottom: 6,
        paddingLeft: edgeLeft,
        paddingRight: edgeRight,
      }}
      pointerEvents={showControls ? "auto" : "none"}
    >
      <View style={styles.statusRow} pointerEvents='none'>
        <View style={styles.clockCenter}>
          <Text style={styles.clockText}>{clock}</Text>
        </View>
        <View style={styles.statusRight}>
          {playMethod && (
            <Text style={styles.statusBadgeText}>
              {playMethod === "Transcode" ? "TC" : "HW+"}
            </Text>
          )}
          {throughputText && (
            <Text style={styles.throughputText}>{throughputText}</Text>
          )}
          {battery && (
            <View style={styles.batteryRow} testID='header-battery-status'>
              <Ionicons
                name={
                  battery.isCharging
                    ? "battery-charging"
                    : battery.percent <= 20
                      ? "battery-dead"
                      : battery.percent <= 60
                        ? "battery-half"
                        : "battery-full"
                }
                size={13}
                color={
                  battery.isCharging
                    ? "#4ADE80"
                    : battery.percent <= 15
                      ? "#F87171"
                      : "rgba(245, 247, 250, 0.82)"
                }
              />
              <Text style={styles.batteryText}>{battery.percent}%</Text>
            </View>
          )}
        </View>
      </View>
      <View style={styles.barRow}>
        <View style={styles.leftGroup}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [
              styles.circlePill,
              pressed && styles.buttonPressed,
            ]}
            accessibilityRole='button'
            accessibilityLabel={t("common.close")}
          >
            <Ionicons
              name='arrow-back'
              size={ICON_SIZES.HEADER + 1}
              color={PLAYER_THEME.TEXT_PRIMARY}
            />
          </Pressable>
        </View>

        <View style={styles.rightPill} testID='header-right-pill'>
          <ZoomToggle
            isZoomedToFill={isZoomedToFill}
            onToggle={onZoomToggle ?? (() => {})}
            disabled={!onZoomToggle}
          />
          {showRotateButton && (
            <Pressable
              onPress={toggleOrientation}
              disabled={isTogglingOrientation}
              style={({ pressed }) => [
                styles.pillButton,
                pressed && !isTogglingOrientation && styles.buttonPressed,
              ]}
              accessibilityRole='button'
              accessibilityLabel={t("accessibility.toggle_orientation")}
              testID='header-rotate-button'
            >
              <MaterialIcons
                name='screen-rotation'
                size={ICON_SIZES.HEADER - 1}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Pressable>
          )}
          <QualityQuickPicker
            item={item}
            subtitleDelay={subtitleDelay}
            onBitrateChange={onBitrateChange}
          />
          {showMoreMenu && (
            <View pointerEvents='auto'>
              <DropdownView
                showTechnicalInfo={showTechnicalInfo}
                onToggleTechnicalInfo={onToggleTechnicalInfo}
                onOpenSkipIntroOutro={onOpenSkipIntroOutro}
                skipIntroOutroBadge={skipIntroOutroBadge}
                sleepTimerMinutes={sleepTimerMinutes}
                onSetSleepTimer={onSetSleepTimer}
                onCancelSleepTimer={onCancelSleepTimer}
                onStartPictureInPicture={
                  !Platform.isTV ? startPictureInPicture : undefined
                }
                onOpenCast={!Platform.isTV ? onOpenCast : undefined}
                castConnected={castConnected}
                castConnecting={castConnecting}
                castDeviceName={castDeviceName}
              />
            </View>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  statusRow: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    minHeight: 18,
    marginBottom: 4,
  },
  clockCenter: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  statusRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  barRow: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  leftGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  circlePill: {
    width: PLAYER_PILL.HEIGHT,
    height: PLAYER_PILL.HEIGHT,
    borderRadius: PLAYER_PILL.RADIUS,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: PLAYER_PILL.BORDER_WIDTH,
    borderColor: PLAYER_THEME.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  rightPill: {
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
  buttonPressed: {
    backgroundColor: PLAYER_THEME.SURFACE_PRESSED,
    transform: [{ scale: 0.94 }],
  },
  statusBadgeText: {
    color: "rgba(245, 247, 250, 0.88)",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.3,
    fontVariant: ["tabular-nums"],
  },
  clockText: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  throughputText: {
    color: "rgba(245, 247, 250, 0.78)",
    fontSize: 11,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  batteryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  batteryText: {
    color: "rgba(245, 247, 250, 0.78)",
    fontSize: 11,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
});
