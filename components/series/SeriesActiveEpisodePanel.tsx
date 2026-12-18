import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/common/Text";
import { ItemTechnicalDetails } from "@/components/ItemTechnicalDetails";
import { UnplayableNotice } from "@/components/item/UnplayableNotice";
import { MediaSourceButton } from "@/components/MediaSourceButton";
import { PlayButton } from "@/components/PlayButton";
import { SyncPlayQueueButton } from "@/components/syncplay/SyncPlayQueueButton";
import { HillsTheme } from "@/constants/Colors";
import { MEDIA_OPTIONS_BUTTON_SIZE } from "@/constants/Values";
import { useDetailPlayOptions } from "@/hooks/useDetailPlayOptions";
import type { ThemeColors } from "@/hooks/useImageColorsReturn";
import { useVersionItemState } from "@/hooks/useVersionItem";
import { useDownload } from "@/providers/DownloadProvider";
import { useSettings } from "@/utils/atoms/settings";
import { isPlayableItem } from "@/utils/jellyfin/media/isPlayableItem";
import { getPlayingRunTimeTicks } from "@/utils/jellyfin/mediaSourceVersion";
import { formatDuration, runtimeTicksToMinutes } from "@/utils/time";

const HILLS_PLAY_COLORS: ThemeColors = {
  primary: HillsTheme.accent,
  text: HillsTheme.accentForeground,
};

interface Props {
  episode: BaseItemDto;
  isOffline: boolean;
}

export const SeriesActiveEpisodePlaceholder = () => (
  <View style={styles.container}>
    <View style={styles.headingRow}>
      <View style={styles.headingPlaceholder} />
    </View>
    <View style={styles.technicalWrap}>
      <ItemTechnicalDetails loading />
    </View>
    <View style={styles.actionRow}>
      <View style={[styles.buttonPlaceholder, { flex: 1 }]} />
      <View style={styles.buttonPlaceholder} />
    </View>
  </View>
);

export const SeriesActiveEpisodePanel: React.FC<Props> = ({
  episode,
  isOffline,
}) => {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const { getDownloadedItemById } = useDownload();

  const downloadedItem = episode.Id
    ? getDownloadedItemById(episode.Id)
    : undefined;
  const downloadedTracks = isOffline ? downloadedItem?.userData : undefined;
  const isDownloaded = Boolean(downloadedItem);

  const { selectedOptions, changeOptions } = useDetailPlayOptions(
    episode,
    settings,
    downloadedTracks,
  );

  const { versionItem, isPending: isVersionPending } = useVersionItemState(
    episode,
    episode.MediaSources,
    isDownloaded ? undefined : selectedOptions.mediaSource?.Id,
  );

  const playButtonItem = useMemo(
    () =>
      versionItem && versionItem !== episode
        ? {
            ...episode,
            RunTimeTicks: getPlayingRunTimeTicks(episode, versionItem),
            UserData: versionItem.UserData,
          }
        : episode,
    [episode, versionItem],
  );

  const episodeTag =
    episode.ParentIndexNumber != null && episode.IndexNumber != null
      ? `S${episode.ParentIndexNumber}:E${episode.IndexNumber}`
      : null;

  const resumeTicks = playButtonItem.UserData?.PlaybackPositionTicks ?? 0;
  const playLabel = useMemo(() => {
    const prefix =
      resumeTicks > 0 ? t("home.continue_watching") : t("player.play");
    const tagPart = episodeTag ? ` · ${episodeTag}` : "";
    const timePart = resumeTicks > 0 ? ` (${formatDuration(resumeTicks)})` : "";
    return `${prefix}${tagPart}${timePart}`;
  }, [episodeTag, resumeTicks, t]);

  const runtimeText = episode.RunTimeTicks
    ? runtimeTicksToMinutes(episode.RunTimeTicks)
    : null;

  const episodeHeading = [episodeTag, episode.Name].filter(Boolean).join(" · ");

  return (
    <View testID='series-active-episode-panel' style={styles.container}>
      {episodeHeading ? (
        <View style={styles.headingRow}>
          <Text numberOfLines={1} style={styles.episodeHeading}>
            {episodeHeading}
          </Text>
          {runtimeText ? (
            <Text numberOfLines={1} style={styles.runtimeText}>
              {runtimeText}
            </Text>
          ) : null}
        </View>
      ) : null}

      {!isOffline &&
        selectedOptions.mediaSource?.MediaStreams &&
        selectedOptions.mediaSource.MediaStreams.length > 0 && (
          <View style={styles.technicalWrap}>
            <ItemTechnicalDetails
              source={selectedOptions.mediaSource}
              selectedAudioIndex={selectedOptions.audioIndex}
              selectedSubtitleIndex={selectedOptions.subtitleIndex}
            />
          </View>
        )}

      {isPlayableItem(episode) ? (
        <View style={styles.actionRow}>
          <PlayButton
            selectedOptions={selectedOptions}
            item={playButtonItem}
            colors={HILLS_PLAY_COLORS}
            label={playLabel}
            prefetchNativePlayback
            disabled={isVersionPending}
          />
          <SyncPlayQueueButton
            items={[episode]}
            color={HILLS_PLAY_COLORS.primary}
            iconColor={HILLS_PLAY_COLORS.text}
            trailingGap={10}
          />
          {!isOffline && (
            <MediaSourceButton
              selectedOptions={selectedOptions}
              onOptionsChange={changeOptions}
              item={episode}
              colors={HILLS_PLAY_COLORS}
            />
          )}
        </View>
      ) : (
        <UnplayableNotice item={episode} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  headingRow: {
    minHeight: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  headingPlaceholder: {
    width: "50%",
    height: 12,
    borderRadius: 4,
    backgroundColor: HillsTheme.surfaceSubtle,
  },
  buttonPlaceholder: {
    width: MEDIA_OPTIONS_BUTTON_SIZE,
    height: MEDIA_OPTIONS_BUTTON_SIZE,
    borderRadius: MEDIA_OPTIONS_BUTTON_SIZE / 2,
    backgroundColor: HillsTheme.surfaceSubtle,
  },
  episodeHeading: {
    flex: 1,
    color: HillsTheme.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  runtimeText: {
    color: HillsTheme.textSecondary,
    fontSize: 12,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  technicalWrap: {
    marginHorizontal: -16,
    marginBottom: -6,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
});
