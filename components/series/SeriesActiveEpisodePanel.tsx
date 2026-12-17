import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/common/Text";
import type { SelectedOptions } from "@/components/ItemContent";
import { ItemTechnicalDetails } from "@/components/ItemTechnicalDetails";
import { UnplayableNotice } from "@/components/item/UnplayableNotice";
import { MediaSourceButton } from "@/components/MediaSourceButton";
import { PlayButton } from "@/components/PlayButton";
import { SyncPlayQueueButton } from "@/components/syncplay/SyncPlayQueueButton";
import { HillsTheme } from "@/constants/Colors";
import useDefaultPlaySettings from "@/hooks/useDefaultPlaySettings";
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

  const {
    defaultAudioIndex,
    defaultBitrate,
    defaultMediaSource,
    defaultSubtitleIndex,
  } = useDefaultPlaySettings(episode, settings);

  const [selectedOptions, setSelectedOptions] = useState<
    SelectedOptions | undefined
  >(undefined);

  useEffect(() => {
    setSelectedOptions({
      bitrate: defaultBitrate,
      mediaSource: defaultMediaSource ?? undefined,
      subtitleIndex:
        downloadedTracks?.subtitleStreamIndex ?? defaultSubtitleIndex ?? -1,
      audioIndex: downloadedTracks?.audioStreamIndex ?? defaultAudioIndex,
    });
  }, [
    episode.Id,
    defaultAudioIndex,
    defaultBitrate,
    defaultMediaSource,
    defaultSubtitleIndex,
    downloadedTracks,
  ]);

  const { versionItem, isPending: isVersionPending } = useVersionItemState(
    episode,
    episode.MediaSources,
    isDownloaded ? undefined : selectedOptions?.mediaSource?.Id,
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

  if (!selectedOptions) return null;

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
              setSelectedOptions={setSelectedOptions}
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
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
