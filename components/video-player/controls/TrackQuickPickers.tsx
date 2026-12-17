import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { type FC, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, View } from "react-native";
import {
  type OptionGroup,
  PlatformDropdown,
} from "@/components/PlatformDropdown";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import { useSettings } from "@/utils/atoms/settings";
import { resolveRouteTrackIndexes } from "@/utils/directPlayer/routeTrackIndexes";
import { ICON_SIZES, PLAYER_PILL, PLAYER_THEME } from "./constants";
import { usePlayerContext } from "./contexts/PlayerContext";
import { useVideoContext } from "./contexts/VideoContext";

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

  const audioGroups = useMemo<OptionGroup[]>(() => {
    if (!audioTracks || audioTracks.length === 0) return [];
    return [
      {
        title: t("player.menu.audio"),
        options: audioTracks.map((track) => ({
          type: "radio" as const,
          label: track.name,
          value: track.index.toString(),
          selected: selected.audioIndex === track.index,
          onPress: () => track.setTrack(),
        })),
      },
    ];
  }, [audioTracks, selected.audioIndex, t]);

  const subtitleGroups = useMemo<OptionGroup[]>(() => {
    if (!subtitleTracks || subtitleTracks.length === 0) return [];
    const groups: OptionGroup[] = [
      {
        title: t("player.menu.subtitles"),
        options: subtitleTracks.map((sub) => ({
          type: "radio" as const,
          label: sub.name,
          value: sub.index.toString(),
          selected: selected.subtitleIndex === sub.index,
          onPress: () => sub.setTrack(),
        })),
      },
    ];
    if (onOpenSubtitleScale) {
      groups.push({
        title: t("player.menu.subtitle_scale"),
        options: [
          {
            type: "action" as const,
            label: `${t("player.menu.subtitle_scale")}: ${settings.subtitleSize.toFixed(1)}×`,
            disabled: pluginSettings?.subtitleSize?.locked,
            onPress: onOpenSubtitleScale,
          },
        ],
      });
    }
    if (onSubtitleDelayChange) {
      groups.push({
        title: t("player.subtitle_sync"),
        options: SUBTITLE_SYNC_OFFSETS.map((seconds) => ({
          type: "radio" as const,
          label: `${seconds > 0 ? "+" : ""}${seconds} s`,
          value: seconds.toString(),
          selected: subtitleDelay === seconds,
          onPress: () => onSubtitleDelayChange(seconds),
        })),
      });
    }
    return groups;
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
      {audioGroups.length > 0 && (
        <PlatformDropdown
          title={t("player.menu.audio")}
          groups={audioGroups}
          trigger={
            <View style={styles.iconButton}>
              <Ionicons
                name='musical-notes-outline'
                size={ICON_SIZES.BOTTOM}
                color='#FFFFFF'
              />
            </View>
          }
          bottomSheetConfig={{ enablePanDownToClose: true }}
        />
      )}
      {subtitleGroups.length > 0 && (
        <PlatformDropdown
          title={t("player.menu.subtitles")}
          groups={subtitleGroups}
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
          bottomSheetConfig={{ enablePanDownToClose: true }}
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
