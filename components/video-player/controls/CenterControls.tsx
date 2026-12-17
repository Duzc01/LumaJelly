import { Ionicons } from "@expo/vector-icons";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import {
  Platform,
  Pressable,
  StyleSheet,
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
            <Pressable
              onPress={onLockControls}
              style={({ pressed }) => [
                styles.sideCircleButton,
                pressed && styles.glassPressed,
              ]}
              accessibilityRole='button'
              accessibilityLabel={t("player.lock_controls")}
            >
              <Ionicons
                name='lock-open-outline'
                size={20}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Pressable>
          </View>
        )}

        {/* Center transport cluster — Hills cool-slate dark glass circular pills */}
        <View
          style={[styles.transportRow, isCompact && styles.transportRowCompact]}
          pointerEvents='box-none'
        >
          {!Platform.isTV && (
            <Pressable
              onPress={handleSkipBackward}
              style={({ pressed }) => [
                styles.skipButton,
                pressed && styles.glassPressed,
              ]}
              hitSlop={8}
              accessibilityRole='button'
            >
              <View style={styles.skipInner}>
                <Ionicons
                  name='refresh-outline'
                  size={ICON_SIZES.CENTER}
                  color={PLAYER_THEME.TEXT_PRIMARY}
                  style={{
                    transform: [{ scaleY: -1 }, { rotate: "180deg" }],
                  }}
                />
                <Text style={styles.skipLabel}>{settings?.rewindSkipTime}</Text>
              </View>
            </Pressable>
          )}

          {!Platform.isTV && hasChapters && (
            <Pressable
              onPress={goToPreviousChapter}
              disabled={!hasPreviousChapter}
              style={({ pressed }) => [
                styles.chapterButton,
                pressed && styles.glassPressed,
                { opacity: hasPreviousChapter ? 1 : 0.3 },
              ]}
              accessibilityRole='button'
            >
              <Ionicons
                name='play-back'
                size={22}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Pressable>
          )}

          <Pressable
            onPress={togglePlay}
            style={({ pressed }) => [
              styles.playButton,
              pressed && styles.glassPressed,
            ]}
            accessibilityRole='button'
            accessibilityLabel={isPlaying ? "Pause" : "Play"}
          >
            {!isBuffering ? (
              <Ionicons
                name={isPlaying ? "pause" : "play"}
                size={34}
                color={PLAYER_THEME.TEXT_PRIMARY}
                style={!isPlaying ? { marginLeft: 3 } : undefined}
              />
            ) : (
              <Loader size={"large"} />
            )}
          </Pressable>

          {!Platform.isTV && hasChapters && (
            <Pressable
              onPress={goToNextChapter}
              disabled={!hasNextChapter}
              style={({ pressed }) => [
                styles.chapterButton,
                pressed && styles.glassPressed,
                { opacity: hasNextChapter ? 1 : 0.3 },
              ]}
              accessibilityRole='button'
            >
              <Ionicons
                name='play-forward'
                size={22}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Pressable>
          )}

          {!Platform.isTV && (
            <Pressable
              onPress={handleSkipForward}
              style={({ pressed }) => [
                styles.skipButton,
                pressed && styles.glassPressed,
              ]}
              hitSlop={8}
              accessibilityRole='button'
            >
              <View style={styles.skipInner}>
                <Ionicons
                  name='refresh-outline'
                  size={ICON_SIZES.CENTER}
                  color={PLAYER_THEME.TEXT_PRIMARY}
                />
                <Text style={styles.skipLabel}>
                  {settings?.forwardSkipTime}
                </Text>
              </View>
            </Pressable>
          )}
        </View>

        {/* Right edge: Hills-style vertical speed pill (+ / 1.0× / -) */}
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
    minHeight: 118,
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
    borderWidth: 0.5,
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
    borderWidth: 0.5,
    borderColor: PLAYER_THEME.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  skipButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: 0.5,
    borderColor: PLAYER_THEME.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  chapterButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: 0.5,
    borderColor: PLAYER_THEME.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  glassPressed: {
    backgroundColor: PLAYER_THEME.SURFACE_PRESSED,
    transform: [{ scale: 0.94 }],
  },
  skipInner: {
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
  },
  skipLabel: {
    position: "absolute",
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});
