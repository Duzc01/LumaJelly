import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { getShowApi } from "@jellyfin/sdk/lib/utils/api";
import { useQuery } from "@tanstack/react-query";
import { useAtomValue } from "jotai";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  Pressable,
  StyleSheet,
  TVFocusGuideView,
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

interface TVEpisodeShelfOverlayProps {
  item: BaseItemDto;
  onClose: () => void;
  onSelectEpisode: (episode: BaseItemDto) => void;
}

const CARD_GAP = scaleSize(24);

export const TVEpisodeShelfOverlay: React.FC<TVEpisodeShelfOverlayProps> = ({
  item,
  onClose,
  onSelectEpisode,
}) => {
  const { t } = useTranslation();
  const typography = useScaledTVTypography();
  const scaledSizes = useScaledTVSizes();
  const insets = useSafeAreaInsets();
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const isOffline = useOfflineMode();
  const { getDownloadedItems } = useDownload();

  const [selectedSeasonIndex, setSelectedSeasonIndex] = useState<number>(
    item.ParentIndexNumber ?? 1,
  );
  const currentCardRef = useRef<ViewInstance | null>(null);
  const listRef = useRef<FlatList<BaseItemDto>>(null);

  useTVBackPress(() => {
    onClose();
    return true;
  }, [onClose]);

  const { data: seasons = [] } = useQuery({
    queryKey: ["seasons", item.SeriesId],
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

  useEffect(() => {
    if (seasons.length === 0) return;
    const matchesCurrent = seasons.some(
      (season) => season.IndexNumber === selectedSeasonIndex,
    );
    if (!matchesCurrent) {
      const fallback = seasons.find(
        (season) => season.Id === item.SeasonId,
      )?.IndexNumber;
      setSelectedSeasonIndex(fallback ?? seasons[0]?.IndexNumber ?? 1);
    }
  }, [item.SeasonId, seasons, selectedSeasonIndex]);

  const selectedSeasonId = useMemo(() => {
    const found = seasons.find(
      (season) => season.IndexNumber === selectedSeasonIndex,
    );
    return found?.Id ?? item.SeasonId ?? null;
  }, [item.SeasonId, seasons, selectedSeasonIndex]);

  const { data: episodes = [], isLoading } = useQuery({
    queryKey: ["episodes", item.SeriesId, selectedSeasonId],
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

  const currentEpisodeIndex = useMemo(() => {
    const index = episodes.findIndex((episode) => episode.Id === item.Id);
    return Math.max(index, 0);
  }, [episodes, item.Id]);

  const cardWidth = scaledSizes.posters.episode;

  useEffect(() => {
    if (episodes.length === 0) return;
    const timer = setTimeout(() => {
      if (currentEpisodeIndex > 0) {
        listRef.current?.scrollToIndex({
          index: currentEpisodeIndex,
          animated: false,
          viewPosition: 0.2,
        });
      }
      if (currentCardRef.current) {
        requestTVFocus(currentCardRef.current);
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [currentEpisodeIndex, episodes.length, selectedSeasonId]);

  const handlePressEpisode = useCallback(
    (episode: BaseItemDto) => {
      onClose();
      if (episode.Id !== item.Id) {
        onSelectEpisode(episode);
      }
    },
    [item.Id, onClose, onSelectEpisode],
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
        autoFocus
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
            <View style={styles.seasonTabs}>
              {seasons.map((season) => {
                const indexNum = season.IndexNumber ?? 0;
                const isSelected = indexNum === selectedSeasonIndex;
                return (
                  <TVTabButton
                    key={season.Id ?? String(indexNum)}
                    label={seasonLabel(t, season.Name, season.IndexNumber)}
                    active={isSelected}
                    onSelect={() => setSelectedSeasonIndex(indexNum)}
                    testID={`tv-player-season-${indexNum}`}
                  />
                );
              })}
            </View>
          )}

          <Pressable
            onPress={onClose}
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

        {isLoading ? (
          <View style={styles.loadingContainer}>
            <Loader />
          </View>
        ) : episodes.length === 0 ? (
          <View style={styles.loadingContainer}>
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
            ref={listRef}
            horizontal
            data={episodes}
            keyExtractor={(episode) =>
              episode.Id ?? String(episode.IndexNumber)
            }
            showsHorizontalScrollIndicator={false}
            removeClippedSubviews={false}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            getItemLayout={(_, index) => ({
              length: cardWidth + CARD_GAP,
              offset: (cardWidth + CARD_GAP) * index,
              index,
            })}
            renderItem={({ item: episode, index }) => {
              const isCurrent = episode.Id === item.Id;
              const isInitialFocus = index === currentEpisodeIndex;
              return (
                <TVPosterCard
                  item={episode}
                  orientation='horizontal'
                  width={cardWidth}
                  preferEpisodeImage
                  isCurrent={isCurrent}
                  hasTVPreferredFocus={isInitialFocus}
                  refSetter={
                    isInitialFocus
                      ? (node) => {
                          currentCardRef.current = node;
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
  seasonTabs: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: scaleSize(12),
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
    height: scaleSize(240),
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    overflow: "visible",
  },
  listContent: {
    paddingVertical: scaleSize(16),
    gap: CARD_GAP,
  },
});
