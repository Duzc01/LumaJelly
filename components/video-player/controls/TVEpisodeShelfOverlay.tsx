import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { getShowApi } from "@jellyfin/sdk/lib/utils/api";
import { useQuery } from "@tanstack/react-query";
import { useAtomValue } from "jotai";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  type FlatListProps,
  Pressable,
  StyleSheet,
  TVFocusGuideView,
  useWindowDimensions,
  View,
  type ViewInstance,
} from "react-native";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import { TVPosterCard } from "@/components/tv/TVPosterCard";
import { TVTabButton } from "@/components/tv/TVTabButton";
import { PLAYER_THEME } from "@/components/video-player/controls/constants";
import { HillsTheme } from "@/constants/Colors";
import { useScaledTVSizes } from "@/constants/TVSizes";
import { useScaledTVTypography } from "@/constants/TVTypography";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useTVBackPress } from "@/hooks/useTVBackPress";
import { useDownload } from "@/providers/DownloadProvider";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import {
  getDownloadedEpisodesForSeason,
  getDownloadedSeasonNumbers,
} from "@/utils/downloads/offline-series";
import { requestTVFocus } from "@/utils/requestTVFocus";
import { scaleSize } from "@/utils/scaleSize";
import { seasonLabel } from "@/utils/seasonLabel";
import { createSubmission } from "@/utils/submission";

interface TVEpisodeShelfOverlayProps {
  item: BaseItemDto;
  onClose: () => void;
  onSelectEpisode: (episode: BaseItemDto) => void;
}

const CARD_GAP = scaleSize(24);
const LIST_PADDING = scaleSize(24);
const EPISODE_VIEWABILITY = { itemVisiblePercentThreshold: 60 };

const EpisodeSeparator = () => <View style={styles.episodeSeparator} />;

export const TVEpisodeShelfOverlay: React.FC<TVEpisodeShelfOverlayProps> = ({
  item,
  onClose,
  onSelectEpisode,
}) => {
  const { t } = useTranslation();
  const typography = useScaledTVTypography();
  const scaledSizes = useScaledTVSizes();
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const isOffline = useOfflineMode();
  const { getDownloadedItems } = useDownload();

  const [chosenSeason, setChosenSeason] = useState<BaseItemDto>();
  const currentCardRef = useRef<ViewInstance | null>(null);
  const initialFocusPending = useRef(true);
  const focusFrame = useRef<number | null>(null);
  const submission = useRef(createSubmission()).current;
  const closeShelf = useCallback(() => {
    if (submission.dismiss()) onClose();
  }, [onClose, submission]);

  useTVBackPress(() => {
    closeShelf();
    return true;
  }, [closeShelf]);

  const { data: seasons = [], isLoading: isLoadingSeasons } = useQuery({
    queryKey: [
      "tv-player-seasons",
      api?.basePath,
      user?.Id,
      isOffline,
      item.SeriesId,
    ],
    queryFn: async () => {
      if (isOffline) {
        if (!item.SeriesId) return [];
        return getDownloadedSeasonNumbers(
          getDownloadedItems(),
          item.SeriesId,
        ).map(
          (seasonNumber): BaseItemDto => ({
            Id: String(seasonNumber),
            IndexNumber: seasonNumber,
            SeriesId: item.SeriesId,
          }),
        );
      }
      if (!api || !user?.Id || !item.SeriesId) return [];
      const response = await getShowApi(api).getSeasons({
        seriesId: item.SeriesId,
        userId: user.Id,
        fields: ["ItemCounts", "PrimaryImageAspectRatio"],
      });
      return response.data.Items ?? [];
    },
    enabled: isOffline
      ? Boolean(item.SeriesId)
      : Boolean(api && user?.Id && item.SeriesId),
    staleTime: 60 * 1000,
  });

  const playingSeason =
    seasons.find((season) => season.Id === item.SeasonId) ??
    seasons.find((season) => season.IndexNumber === item.ParentIndexNumber) ??
    seasons[0];
  const selectedSeasonIndex =
    chosenSeason?.IndexNumber ??
    item.ParentIndexNumber ??
    playingSeason?.IndexNumber ??
    1;
  const selectedSeasonId =
    chosenSeason?.Id ?? item.SeasonId ?? playingSeason?.Id;
  const seasonKey = isOffline ? selectedSeasonIndex : selectedSeasonId;

  const { data: episodes = [], isLoading } = useQuery({
    queryKey: [
      "tv-player-episodes",
      api?.basePath,
      user?.Id,
      isOffline,
      item.SeriesId,
      seasonKey,
    ],
    queryFn: async () => {
      if (isOffline) {
        if (!item.SeriesId) return [];
        return getDownloadedEpisodesForSeason(
          getDownloadedItems(),
          item.SeriesId,
          selectedSeasonIndex,
        );
      }
      if (!api || !user?.Id || !item.SeriesId || !selectedSeasonId) return [];
      const response = await getShowApi(api).getEpisodes({
        seriesId: item.SeriesId,
        userId: user.Id,
        seasonId: selectedSeasonId,
        enableUserData: true,
        fields: ["MediaSources", "MediaStreams", "Overview"],
      });
      return response.data.Items ?? [];
    },
    enabled: isOffline
      ? Boolean(item.SeriesId)
      : Boolean(api && user?.Id && item.SeriesId && selectedSeasonId),
    staleTime: 60 * 1000,
  });

  const currentEpisodeIndex = episodes.findIndex(
    (episode) => episode.Id === item.Id,
  );
  const cardWidth = Math.min(scaledSizes.posters.episode, windowHeight * 0.58);
  const rowHeight =
    (cardWidth * 9) / 16 +
    typography.callout * 4 +
    LIST_PADDING * 2 +
    scaleSize(20);
  const bindCurrentCard = useCallback((view: ViewInstance | null) => {
    currentCardRef.current = view;
  }, []);
  const onVisibleEpisodes = useCallback<
    NonNullable<FlatListProps<BaseItemDto>["onViewableItemsChanged"]>
  >(
    ({ viewableItems }) => {
      if (
        !initialFocusPending.current ||
        focusFrame.current !== null ||
        !viewableItems.some(({ item: episode }) => episode.Id === item.Id)
      )
        return;
      focusFrame.current = requestAnimationFrame(() => {
        focusFrame.current = null;
        if (!initialFocusPending.current || !currentCardRef.current) return;
        initialFocusPending.current = false;
        requestTVFocus(currentCardRef.current);
      });
    },
    [item.Id],
  );
  useEffect(() => {
    submission.show();
    return () => {
      submission.dismiss();
      if (focusFrame.current !== null) {
        cancelAnimationFrame(focusFrame.current);
        focusFrame.current = null;
      }
    };
  }, [submission]);

  const handlePressEpisode = useCallback(
    (episode: BaseItemDto) => {
      if (!submission.dismiss()) return;
      onClose();
      if (episode.Id !== item.Id) {
        onSelectEpisode(episode);
      }
    },
    [item.Id, onClose, onSelectEpisode, submission],
  );

  return (
    <View
      style={[
        styles.backdrop,
        {
          paddingLeft: Math.max(insets.left, scaleSize(32)),
          paddingRight: Math.max(insets.right, scaleSize(32)),
          paddingBottom: Math.max(insets.bottom, scaleSize(24)),
        },
      ]}
      pointerEvents='box-none'
      testID='tv-episode-shelf-overlay'
    >
      <TVFocusGuideView
        trapFocusUp
        trapFocusDown
        trapFocusLeft
        trapFocusRight
        style={styles.sheet}
      >
        <View style={styles.headerRow}>
          <Text
            style={[styles.title, { fontSize: typography.title }]}
            numberOfLines={1}
          >
            {t("common.episodes")}
          </Text>

          {seasons.length > 1 && (
            <FlatList
              horizontal
              data={seasons}
              keyExtractor={(season) => season.Id ?? String(season.IndexNumber)}
              removeClippedSubviews={false}
              showsHorizontalScrollIndicator={false}
              style={styles.seasonList}
              contentContainerStyle={styles.seasonTabs}
              renderItem={({ item: season }) => {
                const indexNum = season.IndexNumber ?? 0;
                const isSelected = isOffline
                  ? indexNum === selectedSeasonIndex
                  : season.Id === selectedSeasonId;
                return (
                  <TVTabButton
                    label={seasonLabel(t, season.Name, season.IndexNumber)}
                    active={isSelected}
                    onSelect={() => {
                      initialFocusPending.current = false;
                      setChosenSeason(season);
                    }}
                    testID={`tv-player-season-${indexNum}`}
                  />
                );
              }}
            />
          )}

          <Pressable
            onPress={closeShelf}
            style={({ focused }) => [
              styles.closeButton,
              focused && styles.closeButtonFocused,
            ]}
            accessibilityRole='button'
            accessibilityLabel={t("common.close")}
            testID='tv-episode-shelf-close'
          >
            {({ focused }) => (
              <Ionicons
                name='close'
                size={scaleSize(26)}
                color={
                  focused ? HillsTheme.accentForeground : HillsTheme.textPrimary
                }
              />
            )}
          </Pressable>
        </View>

        {isLoading || (!isOffline && !selectedSeasonId && isLoadingSeasons) ? (
          <View style={[styles.loadingContainer, { height: rowHeight }]}>
            <Loader />
          </View>
        ) : episodes.length === 0 ? (
          <View style={[styles.loadingContainer, { height: rowHeight }]}>
            <Text
              style={{
                fontSize: typography.body,
                color: HillsTheme.textSecondary,
              }}
            >
              {t("item_card.no_episodes_for_this_season")}
            </Text>
          </View>
        ) : (
          <FlatList
            key={seasonKey}
            testID='tv-episode-shelf-list'
            horizontal
            data={episodes}
            keyExtractor={(episode) =>
              episode.Id ?? String(episode.IndexNumber)
            }
            showsHorizontalScrollIndicator={false}
            removeClippedSubviews={false}
            style={[styles.list, { height: rowHeight }]}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={EpisodeSeparator}
            initialScrollIndex={
              currentEpisodeIndex > 0 ? currentEpisodeIndex : undefined
            }
            onViewableItemsChanged={onVisibleEpisodes}
            viewabilityConfig={EPISODE_VIEWABILITY}
            getItemLayout={(_, index) => ({
              length: cardWidth,
              offset: LIST_PADDING + (cardWidth + CARD_GAP) * index,
              index,
            })}
            renderItem={({ item: episode }) => {
              const isCurrent = episode.Id === item.Id;
              return (
                <TVPosterCard
                  item={episode}
                  orientation='horizontal'
                  width={cardWidth}
                  preferEpisodeImage
                  isCurrent={isCurrent}
                  refSetter={isCurrent ? bindCurrentCard : undefined}
                  onFocus={
                    isCurrent
                      ? () => {
                          initialFocusPending.current = false;
                        }
                      : undefined
                  }
                  onPress={() => handlePressEpisode(episode)}
                />
              );
            }}
          />
        )}
      </TVFocusGuideView>
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "transparent",
    justifyContent: "flex-end",
    zIndex: 40,
  },
  sheet: {
    maxHeight: "82%",
    overflow: "hidden",
    backgroundColor: PLAYER_THEME.POPOVER_SURFACE,
    borderRadius: scaleSize(20),
    borderWidth: 1,
    borderColor: PLAYER_THEME.BORDER,
    paddingHorizontal: scaleSize(28),
    paddingTop: scaleSize(22),
    paddingBottom: scaleSize(18),
    gap: scaleSize(16),
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: scaleSize(20),
  },
  title: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontWeight: "700",
  },
  seasonList: {
    flex: 1,
    overflow: "hidden",
  },
  seasonTabs: {
    alignItems: "center",
    gap: scaleSize(12),
    padding: scaleSize(6),
  },
  closeButton: {
    width: scaleSize(44),
    height: scaleSize(44),
    borderRadius: scaleSize(22),
    backgroundColor: PLAYER_THEME.SURFACE,
    borderWidth: 1,
    borderColor: PLAYER_THEME.BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  closeButtonFocused: {
    backgroundColor: HillsTheme.accentSolid,
    borderColor: HillsTheme.accentSolid,
  },
  loadingContainer: {
    flexShrink: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    flexGrow: 0,
    flexShrink: 1,
    overflow: "hidden",
  },
  listContent: {
    padding: LIST_PADDING,
  },
  episodeSeparator: {
    width: CARD_GAP,
  },
});
