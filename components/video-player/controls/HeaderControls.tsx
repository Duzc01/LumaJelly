import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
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
import { HEADER_LAYOUT, ICON_SIZES, PLAYER_THEME } from "./constants";
import DropdownView from "./dropdown/DropdownView";
import { PlaybackSpeedScope } from "./utils/playback-speed-settings";
import { shouldShowPlayerMenu } from "./utils/shouldShowPlayerMenu";
import { type AspectRatio } from "./VideoScalingModeSelector";
import { ZoomToggle } from "./ZoomToggle";

interface HeaderControlsProps {
  item: BaseItemDto;
  showControls: boolean;
  startPictureInPicture?: () => Promise<void>;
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
  getTechnicalInfo?: () => Promise<TechnicalInfo>;
  fallbackBitrate?: number | null;
  playMethod?: "DirectPlay" | "DirectStream" | "Transcode";
  onManualOrientationChange?: () => void;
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
  switchOnEpisodeMode,
  goToPreviousItem: _goToPreviousItem,
  goToNextItem: _goToNextItem,
  previousItem: _previousItem,
  nextItem: _nextItem,
  aspectRatio: _aspectRatio = "default",
  isZoomedToFill = false,
  onZoomToggle,
  playbackSpeed = 1.0,
  setPlaybackSpeed,
  subtitleDelay = 0,
  onSubtitleDelayChange,
  showTechnicalInfo = false,
  onToggleTechnicalInfo,
  onOpenSubtitleScale,
  getTechnicalInfo,
  fallbackBitrate,
  playMethod,
  onManualOrientationChange,
}) => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useControlsSafeAreaInsets();
  const lightHapticFeedback = useHaptic("light");
  const { orientation, lockOrientation } = useOrientation();
  const [isTogglingOrientation, setIsTogglingOrientation] = useState(false);
  const [clock, setClock] = useState(formatClock);
  const [throughputText, setThroughputText] = useState<string | null>(() =>
    formatThroughput(null, fallbackBitrate),
  );

  useEffect(() => {
    if (!showControls) return;
    setClock(formatClock());
    const interval = setInterval(() => setClock(formatClock()), 15_000);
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

  // Keep the top bar clear of Android's top immersive pull-down edge even when
  // SystemBars hidden reports insets.top = 0.
  const safeTop = Math.max(insets.top, Platform.OS === "android" ? 16 : 8);

  return (
    <View
      style={{
        paddingTop: safeTop + HEADER_LAYOUT.CONTAINER_PADDING - 4,
        paddingBottom: HEADER_LAYOUT.CONTAINER_PADDING - 4,
        paddingLeft: insets.left + HEADER_LAYOUT.CONTAINER_PADDING + 4,
        paddingRight: insets.right + HEADER_LAYOUT.CONTAINER_PADDING + 4,
      }}
      pointerEvents={showControls ? "auto" : "none"}
    >
      {/* Hills-style top status row: centered clock + right-aligned HW+ & throughput */}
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
        </View>
      </View>
      <View style={styles.barRow}>
        {/* Left: bare crisp white back arrow (Hills style) */}
        <View style={styles.leftGroup}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [
              styles.backButton,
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

        {/* Right: clean bare white utility icons */}
        <View style={styles.rightGroup}>
          {/* Rotate toggle is Android-only: iOS does not reliably rotate the
            player back to portrait programmatically. */}
          {Platform.OS === "android" && (
            <Pressable
              onPress={toggleOrientation}
              disabled={isTogglingOrientation}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole='button'
              accessibilityLabel={t("accessibility.toggle_orientation")}
              accessibilityHint={t("accessibility.toggle_orientation_hint")}
            >
              <MaterialIcons
                name='screen-rotation'
                size={ICON_SIZES.HEADER}
                color={PLAYER_THEME.TEXT_PRIMARY}
                style={{ opacity: isTogglingOrientation ? 0.5 : 1 }}
              />
            </Pressable>
          )}
          {item?.Type === "Episode" && (
            <Pressable
              onPress={switchOnEpisodeMode}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole='button'
            >
              <Ionicons
                name='list'
                size={ICON_SIZES.HEADER}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Pressable>
          )}
          <ZoomToggle
            isZoomedToFill={isZoomedToFill}
            onToggle={onZoomToggle ?? (() => {})}
            disabled={!onZoomToggle}
          />
          {!Platform.isTV && startPictureInPicture && (
            <Pressable
              onPress={startPictureInPicture}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole='button'
            >
              <MaterialIcons
                name='picture-in-picture-alt'
                size={ICON_SIZES.HEADER}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Pressable>
          )}
          {onToggleTechnicalInfo && (
            <Pressable
              onPress={() => {
                lightHapticFeedback();
                onToggleTechnicalInfo();
              }}
              style={({ pressed }) => [
                styles.iconButton,
                showTechnicalInfo && styles.activeIconButton,
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole='button'
              accessibilityLabel={t("player.menu.show_technical_info")}
            >
              <Ionicons
                name='information-circle-outline'
                size={ICON_SIZES.HEADER}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Pressable>
          )}
          {shouldShowPlayerMenu({ isTV: Platform.isTV }) && (
            <View pointerEvents='auto'>
              <DropdownView
                playbackSpeed={playbackSpeed}
                setPlaybackSpeed={setPlaybackSpeed}
                subtitleDelay={subtitleDelay}
                onSubtitleDelayChange={onSubtitleDelayChange}
                showTechnicalInfo={showTechnicalInfo}
                onToggleTechnicalInfo={onToggleTechnicalInfo}
                onOpenSubtitleScale={onOpenSubtitleScale}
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
    marginBottom: 2,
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
  rightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPressed: {
    backgroundColor: PLAYER_THEME.SURFACE_PRESSED,
    transform: [{ scale: 0.94 }],
  },
  activeIconButton: {
    backgroundColor: "rgba(255, 255, 255, 0.14)",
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
});
