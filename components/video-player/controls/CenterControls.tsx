import { Ionicons } from "@expo/vector-icons";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Loader } from "@/components/Loader";
import { useControlsSafeAreaInsets } from "@/hooks/useControlsSafeAreaInsets";
import {
  PLAYER_PILL,
  PLAYER_THEME,
  resolveHorizontalEdgeInset,
} from "./constants";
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
  handleSkipBackward: _handleSkipBackward,
  handleSkipForward: _handleSkipForward,
  hasChapters: _hasChapters = false,
  hasPreviousChapter: _hasPreviousChapter = false,
  hasNextChapter: _hasNextChapter = false,
  goToPreviousChapter: _goToPreviousChapter,
  goToNextChapter: _goToNextChapter,
  onLockControls,
  playbackSpeed = 1.0,
  setPlaybackSpeed,
}) => {
  const { t } = useTranslation();
  const insets = useControlsSafeAreaInsets();
  const edgeLeft = resolveHorizontalEdgeInset(insets.left);
  const edgeRight = resolveHorizontalEdgeInset(insets.right);

  return (
    <View
      style={[
        styles.container,
        {
          paddingLeft: edgeLeft,
          paddingRight: edgeRight,
        },
      ]}
      pointerEvents={showControls ? "box-none" : "none"}
    >
      <View style={styles.centerBand} pointerEvents='box-none'>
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
              testID='center-left-pill'
            >
              <Ionicons
                name='lock-open-outline'
                size={19}
                color={PLAYER_THEME.TEXT_PRIMARY}
              />
            </Pressable>
          </View>
        )}

        {/* Hills clean center frame: mobile shows only buffering spinner (play/pause lives in bottom bar, seek uses gestures); TV retains center button */}
        {Platform.isTV ? (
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
        ) : isBuffering ? (
          <View pointerEvents='none'>
            <Loader size={"large"} />
          </View>
        ) : null}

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
    minHeight: 118,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  leftEdge: {
    position: "absolute",
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  rightEdge: {
    position: "absolute",
    right: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  sideCircleButton: {
    width: PLAYER_PILL.HEIGHT,
    height: PLAYER_PILL.HEIGHT,
    borderRadius: PLAYER_PILL.RADIUS,
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: PLAYER_PILL.BORDER_WIDTH,
    borderColor: PLAYER_THEME.BORDER,
    alignItems: "center",
    justifyContent: "center",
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
  glassPressed: {
    backgroundColor: PLAYER_THEME.SURFACE_PRESSED,
    transform: [{ scale: 0.94 }],
  },
});
