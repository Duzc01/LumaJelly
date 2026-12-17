import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { type FC, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, View } from "react-native";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import { useSettings } from "@/utils/atoms/settings";
import { resolveRouteTrackIndexes } from "@/utils/directPlayer/routeTrackIndexes";
import { ICON_SIZES, PLAYER_PILL, PLAYER_THEME } from "./constants";
import { usePlayerContext } from "./contexts/PlayerContext";
import { useVideoContext } from "./contexts/VideoContext";
import { type PlayerPopoverItem, PlayerPopoverMenu } from "./PlayerPopoverMenu";

interface TrackQuickPickersProps {
  subtitleDelay?: number;
  onSubtitleDelayChange?: (seconds: number) => void;
  onOpenSubtitleScale?: () => void;
}

const SUBTITLE_SYNC_OFFSETS = [-5, -2, -1, -0.5, -0.25, 0, 0.25, 0.5, 1, 2, 5];

export const TrackQuickPickers: FC<TrackQuickPickersProps> = ({
  subtitleDelay = 0,
  onSubtitleDelayChange,
  onOpenSubtitleScale,
}) => {
  const { t } = useTranslation();
  const { subtitleTracks, audioTracks } = useVideoContext();
  const { downloadedItem } = usePlayerContext();
  const { settings, pluginSettings } = useSettings();
  const isOffline = useOfflineMode();
  const { subtitleIndex, audioIndex } = useLocalSearchParams<{
    audioIndex: string;
    subtitleIndex: string;
  }>();

  const selected = resolveRouteTrackIndexes({
    audioIndex,
    subtitleIndex,
    offline: isOffline,
    downloaded: downloadedItem?.userData,
  });

  const audioItems = useMemo<PlayerPopoverItem[]>(() => {
    if (!audioTracks || audioTracks.length === 0) return [];
    return audioTracks.map((track) => ({
      type: "action" as const,
      id: `audio-${track.index}`,
      label: track.name,
      selected: selected.audioIndex === track.index,
      onPress: () => track.setTrack(),
    }));
  }, [audioTracks, selected.audioIndex]);

  const subtitleItems = useMemo<PlayerPopoverItem[]>(() => {
    if (!subtitleTracks || subtitleTracks.length === 0) return [];
    const items: PlayerPopoverItem[] = subtitleTracks.map((sub) => ({
      type: "action" as const,
      id: `sub-${sub.index}`,
      label: sub.name,
      selected: selected.subtitleIndex === sub.index,
      onPress: () => sub.setTrack(),
    }));

    if (onOpenSubtitleScale || onSubtitleDelayChange) {
      items.push({ type: "divider", id: "sub-tools-divider" });
    }
    if (onOpenSubtitleScale) {
      items.push({
        type: "action",
        id: "sub-scale",
        label: t("player.menu.subtitle_scale"),
        value: `${settings.subtitleSize.toFixed(1)}×`,
        icon: "text-outline",
        disabled: pluginSettings?.subtitleSize?.locked,
        onPress: onOpenSubtitleScale,
      });
    }
    if (onSubtitleDelayChange) {
      items.push({
        type: "submenu",
        id: "sub-sync",
        label: t("player.subtitle_sync"),
        value: `${subtitleDelay > 0 ? "+" : ""}${subtitleDelay} s`,
        icon: "time-outline",
        items: SUBTITLE_SYNC_OFFSETS.map((seconds) => ({
          type: "action" as const,
          id: `sub-delay-${seconds}`,
          label: `${seconds > 0 ? "+" : ""}${seconds} s`,
          selected: subtitleDelay === seconds,
          onPress: () => onSubtitleDelayChange(seconds),
        })),
      });
    }
    return items;
  }, [
    subtitleTracks,
    selected.subtitleIndex,
    onOpenSubtitleScale,
    settings.subtitleSize,
    pluginSettings?.subtitleSize?.locked,
    onSubtitleDelayChange,
    subtitleDelay,
    t,
  ]);

  if (Platform.isTV) return null;

  const hasActiveSubtitle =
    selected.subtitleIndex !== undefined && selected.subtitleIndex >= 0;

  return (
    <View style={styles.row}>
      {audioItems.length > 0 && (
        <PlayerPopoverMenu
          title={t("player.menu.audio")}
          items={audioItems}
          placement='top-end'
          size='standard'
          accessibilityLabel={t("player.menu.audio")}
          testID='audio-quick-picker'
          trigger={
            <View style={styles.iconButton}>
              <Ionicons
                name='musical-notes-outline'
                size={ICON_SIZES.BOTTOM}
                color='#FFFFFF'
              />
            </View>
          }
        />
      )}
      {subtitleItems.length > 0 && (
        <PlayerPopoverMenu
          title={t("player.menu.subtitles")}
          items={subtitleItems}
          placement='top-end'
          size='standard'
          accessibilityLabel={t("player.menu.subtitles")}
          testID='subtitle-quick-picker'
          trigger={
            <View
              style={[
                styles.iconButton,
                hasActiveSubtitle && styles.activeButton,
              ]}
            >
              <MaterialIcons
                name='closed-caption'
                size={ICON_SIZES.BOTTOM + 1}
                color='#FFFFFF'
              />
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  iconButton: {
    width: PLAYER_PILL.BUTTON_SIZE,
    height: PLAYER_PILL.BUTTON_SIZE,
    borderRadius: PLAYER_PILL.BUTTON_RADIUS,
    alignItems: "center",
    justifyContent: "center",
  },
  activeButton: {
    backgroundColor: PLAYER_THEME.ACCENT_SOFT,
  },
});
