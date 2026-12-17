import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { type FC, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, TouchableOpacity, View } from "react-native";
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
  goToPreviousItem,
  goToNextItem,
  previousItem,
  nextItem,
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

  return (
    <View
      style={{
        paddingTop: insets.top + HEADER_LAYOUT.CONTAINER_PADDING - 2,
        paddingBottom: HEADER_LAYOUT.CONTAINER_PADDING - 2,
        paddingLeft: insets.left + HEADER_LAYOUT.CONTAINER_PADDING + 4,
        paddingRight: insets.right + HEADER_LAYOUT.CONTAINER_PADDING + 4,
      }}
      pointerEvents={showControls ? "box-none" : "none"}
    >
      <View
        style={styles.barRow}
        pointerEvents={showControls ? "box-none" : "none"}
      >
        {/* Left: Back arrow (Hills style) */}
        <View style={styles.leftGroup} pointerEvents='box-none'>
          <TouchableOpacity
            onPress={onClose}
            style={styles.iconButton}
            accessibilityLabel={t("common.close")}
          >
            <Ionicons
              name='arrow-back'
              size={ICON_SIZES.HEADER}
              color='white'
            />
          </TouchableOpacity>
          {playMethod && (
            <View style={styles.badge} pointerEvents='none'>
              <Text style={styles.badgeText}>
                {playMethod === "Transcode" ? "TC" : "HW+"}
              </Text>
            </View>
          )}
        </View>

        {/* Center: Compact live wall-clock + throughput/bitrate (Hills style) */}
        <View pointerEvents='none' style={styles.clockContainer}>
          <View style={styles.statusCluster}>
            <Text style={styles.clockText}>{clock}</Text>
            {throughputText && (
              <Text style={styles.throughputText}>{throughputText}</Text>
            )}
          </View>
        </View>

        {/* Right: Compact utility row */}
        <View style={styles.rightGroup} pointerEvents='box-none'>
          {/* Rotate toggle is Android-only: iOS does not reliably rotate the
            player back to portrait programmatically. */}
          {Platform.OS === "android" && (
            <TouchableOpacity
              onPress={toggleOrientation}
              disabled={isTogglingOrientation}
              style={styles.iconButton}
              accessibilityLabel={t("accessibility.toggle_orientation")}
              accessibilityHint={t("accessibility.toggle_orientation_hint")}
            >
              <MaterialIcons
                name='screen-rotation'
                size={ICON_SIZES.HEADER}
                color='white'
                style={{ opacity: isTogglingOrientation ? 0.5 : 1 }}
              />
            </TouchableOpacity>
          )}
          {item?.Type === "Episode" && (
            <TouchableOpacity
              onPress={switchOnEpisodeMode}
              style={styles.iconButton}
            >
              <Ionicons name='list' size={ICON_SIZES.HEADER} color='white' />
            </TouchableOpacity>
          )}
          {previousItem && (
            <TouchableOpacity
              onPress={goToPreviousItem}
              style={styles.iconButton}
            >
              <Ionicons
                name='play-skip-back'
                size={ICON_SIZES.HEADER - 2}
                color='white'
              />
            </TouchableOpacity>
          )}
          {nextItem && (
            <TouchableOpacity
              onPress={() => goToNextItem({ isAutoPlay: false })}
              style={styles.iconButton}
            >
              <Ionicons
                name='play-skip-forward'
                size={ICON_SIZES.HEADER - 2}
                color='white'
              />
            </TouchableOpacity>
          )}
          {!Platform.isTV && startPictureInPicture && (
            <TouchableOpacity
              onPress={startPictureInPicture}
              style={styles.iconButton}
            >
              <MaterialIcons
                name='picture-in-picture-alt'
                size={ICON_SIZES.HEADER}
                color='white'
              />
            </TouchableOpacity>
          )}
          <ZoomToggle
            isZoomedToFill={isZoomedToFill}
            onToggle={onZoomToggle ?? (() => {})}
            disabled={!onZoomToggle}
          />
          {onToggleTechnicalInfo && (
            <TouchableOpacity
              onPress={() => {
                lightHapticFeedback();
                onToggleTechnicalInfo();
              }}
              style={[
                styles.iconButton,
                showTechnicalInfo && styles.activeIconButton,
              ]}
              accessibilityLabel={t("player.menu.show_technical_info")}
            >
              <Ionicons
                name='information-circle-outline'
                size={ICON_SIZES.HEADER}
                color='white'
              />
            </TouchableOpacity>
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
    gap: 4,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  activeIconButton: {
    backgroundColor: PLAYER_THEME.ACCENT_SOFT,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PLAYER_THEME.BORDER,
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  clockContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  statusCluster: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  clockText: {
    color: "rgba(255, 255, 255, 0.9)",
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  throughputText: {
    color: "rgba(255, 255, 255, 0.76)",
    fontSize: 12,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
});
