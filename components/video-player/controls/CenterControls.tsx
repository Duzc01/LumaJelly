import { Ionicons } from "@expo/vector-icons";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import {
  Platform,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import { useControlsSafeAreaInsets } from "@/hooks/useControlsSafeAreaInsets";
import { useSettings } from "@/utils/atoms/settings";
import { ICON_SIZES, PLAYER_THEME } from "./constants";
import { SpeedPill } from "./SpeedPill";
import { PlaybackSpeedScope } from "./utils/playback-speed-settings";

interface CenterControlsProps {
  showControls: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  showAudioSlider: boolean;
  setShowAudioSlider: (show: boolean) => void;
  togglePlay: () => void;
  handleSkipBackward: () => void;
  handleSkipForward: () => void;
  // Chapter navigation props
  hasChapters?: boolean;
  hasPreviousChapter?: boolean;
  hasNextChapter?: boolean;
  goToPreviousChapter?: () => void;
  goToNextChapter?: () => void;
  // Hills-style side controls (left lock + right speed pill)
  onLockControls?: () => void;
  playbackSpeed?: number;
  setPlaybackSpeed?: (speed: number, scope: PlaybackSpeedScope) => void;
}

export const CenterControls: FC<CenterControlsProps> = ({
  showControls,
  isPlaying,
  isBuffering,
  showAudioSlider: _showAudioSlider,
  setShowAudioSlider: _setShowAudioSlider,
  togglePlay,
  handleSkipBackward,
  handleSkipForward,
  hasChapters = false,
  hasPreviousChapter = false,
  hasNextChapter = false,
  goToPreviousChapter,
  goToNextChapter,
  onLockControls,
  playbackSpeed = 1.0,
  setPlaybackSpeed,
}) => {
  const { settings } = useSettings();
  const { t } = useTranslation();
  const insets = useControlsSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const isCompact = windowWidth < 500;

  return (
    <View
      style={[
        styles.container,
        {
          paddingLeft: insets.left + 16,
          paddingRight: insets.right + 16,
        },
      ]}
      pointerEvents={showControls ? "box-none" : "none"}
    >
      <View style={styles.centerBand} pointerEvents='box-none'>
        {/* Left edge: Hills-style lock button */}
        {!Platform.isTV && onLockControls && (
          <View style={styles.leftEdge} pointerEvents='box-none'>
            <TouchableOpacity
              onPress={onLockControls}
              style={styles.sideCircleButton}
              accessibilityLabel={t("player.lock_controls")}
            >
              <Ionicons name='lock-open-outline' size={20} color='white' />
            </TouchableOpacity>
          </View>
        )}

        {/* Center transport cluster — clean translucent circular pills */}
        <View
          style={[styles.transportRow, isCompact && styles.transportRowCompact]}
          pointerEvents='box-none'
        >
          {!Platform.isTV && (
            <TouchableOpacity
              onPress={handleSkipBackward}
              style={styles.skipButton}
              hitSlop={8}
            >
              <View style={styles.skipInner}>
                <Ionicons
                  name='refresh-outline'
                  size={ICON_SIZES.CENTER}
                  color='white'
                  style={{
                    transform: [{ scaleY: -1 }, { rotate: "180deg" }],
                  }}
                />
                <Text style={styles.skipLabel}>{settings?.rewindSkipTime}</Text>
              </View>
            </TouchableOpacity>
          )}

          {!Platform.isTV && hasChapters && (
            <TouchableOpacity
              onPress={goToPreviousChapter}
              disabled={!hasPreviousChapter}
              style={[
                styles.chapterButton,
                { opacity: hasPreviousChapter ? 1 : 0.3 },
              ]}
            >
              <Ionicons name='play-back' size={22} color='white' />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={togglePlay}
            style={styles.playButton}
            accessibilityLabel={isPlaying ? "Pause" : "Play"}
          >
            {!isBuffering ? (
              <Ionicons
                name={isPlaying ? "pause" : "play"}
                size={34}
                color='white'
                style={!isPlaying ? { marginLeft: 3 } : undefined}
              />
            ) : (
              <Loader size={"large"} />
            )}
          </TouchableOpacity>

          {!Platform.isTV && hasChapters && (
            <TouchableOpacity
              onPress={goToNextChapter}
              disabled={!hasNextChapter}
              style={[
                styles.chapterButton,
                { opacity: hasNextChapter ? 1 : 0.3 },
              ]}
            >
              <Ionicons name='play-forward' size={22} color='white' />
            </TouchableOpacity>
          )}

          {!Platform.isTV && (
            <TouchableOpacity
              onPress={handleSkipForward}
              style={styles.skipButton}
              hitSlop={8}
            >
              <View style={styles.skipInner}>
                <Ionicons
                  name='refresh-outline'
                  size={ICON_SIZES.CENTER}
                  color='white'
                />
                <Text style={styles.skipLabel}>
                  {settings?.forwardSkipTime}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        </View>

        {/* Right edge: Hills-style vertical speed pill (+ / 1.0x / -) */}
        {!Platform.isTV && setPlaybackSpeed && (
          <View style={styles.rightEdge} pointerEvents='box-none'>
            <SpeedPill
              playbackSpeed={playbackSpeed}
              setPlaybackSpeed={setPlaybackSpeed}
            />
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
  },
  centerBand: {
    minHeight: 112,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  leftEdge: {
    position: "absolute",
    left: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  rightEdge: {
    position: "absolute",
    right: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  sideCircleButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PLAYER_THEME.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  transportRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 24,
  },
  transportRowCompact: {
    gap: 12,
  },
  playButton: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PLAYER_THEME.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  skipButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PLAYER_THEME.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  chapterButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PLAYER_THEME.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  skipInner: {
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
  },
  skipLabel: {
    position: "absolute",
    color: "white",
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});
