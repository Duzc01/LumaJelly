import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { getShowApi } from "@jellyfin/sdk/lib/utils/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { atom, useAtom } from "jotai";
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { buildItemCards } from "@/components/cards/CardData";
import { Image } from "@/components/common/ServerImage";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import {
  SeasonDropdown,
  type SeasonIndexState,
} from "@/components/series/SeasonDropdown";
import { useDownload } from "@/providers/DownloadProvider";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import {
  getDownloadedEpisodesForSeason,
  getDownloadedSeasonNumbers,
} from "@/utils/downloads/offline-series";
import { getUserItemData } from "@/utils/jellyfin/user-library/getUserItemData";
import { runtimeTicksToSeconds } from "@/utils/time";
import { PLAYER_THEME } from "./constants";
import { PlayerSideDrawer } from "./PlayerSideDrawer";

type Props = {
  item: BaseItemDto;
  close: () => void;
  goToItem: (item: BaseItemDto) => void;
};

export const seasonIndexAtom = atom<SeasonIndexState>({});

export const EpisodeList: React.FC<Props> = ({ item, close, goToItem }) => {
  const { t } = useTranslation();
  const [api] = useAtom(apiAtom);
  const [user] = useAtom(userAtom);
  const [seasonIndexState, setSeasonIndexState] = useAtom(seasonIndexAtom);
  const isOffline = useOfflineMode();

  // Set the initial season index
  useEffect(() => {
    if (item.SeriesId) {
      setSeasonIndexState((prev) => ({
        ...prev,
        [item.ParentId ?? ""]: item.ParentIndexNumber ?? 0,
      }));
    }
  }, []);

  // Read the live (cached) downloads DB inside the query rather than the
  // provider's downloadedItems snapshot. The snapshot only refreshes on the
  // provider refreshKey, so after updateDownloadedItem() invalidates
  // ["episodes"]/["seasons"] (e.g. progress/played writes) the refetch would
  // return stale data. getAllDownloadedItems() is cached, so this stays cheap.
  const { getDownloadedItems } = useDownload();

  const seasonIndex = seasonIndexState[item.ParentId ?? ""];

  const { data: seasons } = useQuery({
    queryKey: ["seasons", item.SeriesId],
    queryFn: async () => {
      if (isOffline) {
        if (!item.SeriesId) return [];
        const seasonNumbers = getDownloadedSeasonNumbers(
          getDownloadedItems(),
          item.SeriesId,
        );
        // Fake season objects, unnamed: SeasonDropdown names them in the
        // app's language, which a name cached here would not follow.
        return seasonNumbers.map((seasonNumber) => ({
          Id: seasonNumber?.toString(),
          IndexNumber: seasonNumber,
          SeriesId: item.SeriesId,
        }));
      }

      if (!api || !user?.Id || !item.SeriesId) return [];
      const response = await getShowApi(api).getSeasons({
        seriesId: item.SeriesId,
        userId: user.Id,
        fields: [
          "ItemCounts",
          "PrimaryImageAspectRatio",
          "CanDelete",
          "MediaSourceCount",
        ],
      });
      return response.data.Items;
    },
    enabled: isOffline
      ? !!item.SeriesId
      : !!api && !!user?.Id && !!item.SeasonId,
  });

  const selectedSeasonId: string | null = useMemo(
    () =>
      seasons
        ?.find((season: any) => season.IndexNumber === seasonIndex)
        ?.Id?.toString() || null,
    [seasons, seasonIndex],
  );

  const { data: episodes, isLoading: episodesLoading } = useQuery({
    queryKey: ["episodes", item.SeriesId, selectedSeasonId],
    queryFn: async () => {
      if (isOffline) {
        if (!item.SeriesId || typeof seasonIndex !== "number") return [];
        return getDownloadedEpisodesForSeason(
          getDownloadedItems(),
          item.SeriesId,
          seasonIndex,
        );
      }
      if (!api || !user?.Id || !item.Id || !selectedSeasonId) return [];
      const res = await getShowApi(api).getEpisodes({
        seriesId: item.SeriesId || "",
        userId: user.Id,
        seasonId: selectedSeasonId || undefined,
        enableUserData: true,
        fields: ["MediaSources", "MediaStreams", "Overview"],
      });

      return res.data.Items;
    },
    enabled: !!api && !!user?.Id && !!selectedSeasonId,
  });

  const episodeById = useMemo(
    () => new Map((episodes ?? []).map((e: BaseItemDto) => [e.Id, e])),
    [episodes],
  );

  // The shared card plus the runtime line; the overview goes in the footer
  // because it is far longer than anything a card carries.
  const episodeCards = useMemo(() => {
    const base = buildItemCards(episodes ?? [], {
      api,
      kind: "wide",
      useEpisodePoster: true,
      selectedId: item.Id,
    });
    return base.map((card) => ({
      ...card,
      detail: runtimeTicksToSeconds(episodeById.get(card.id)?.RunTimeTicks),
    }));
  }, [episodes, api, item.Id, episodeById]);

  const queryClient = useQueryClient();
  useEffect(() => {
    // Don't prefetch when offline - data is already local
    if (isOffline) return;

    for (const e of episodes || []) {
      queryClient.prefetchQuery({
        queryKey: ["item", e.Id],
        queryFn: async () => {
          if (!e.Id) return;
          const res = await getUserItemData({
            api,
            userId: user?.Id,
            itemId: e.Id,
          });
          return res;
        },
        staleTime: 60 * 5 * 1000,
      });
    }
  }, [episodes, isOffline]);

  return (
    <PlayerSideDrawer
      title={t("common.episodes")}
      onClose={close}
      headerLeft={
        seasons && seasons.length > 0 && !episodesLoading && episodes ? (
          <SeasonDropdown
            item={item}
            seasons={seasons}
            state={seasonIndexState}
            onSelect={(season) => {
              setSeasonIndexState((prev) => ({
                ...prev,
                [item.ParentId ?? ""]: season.IndexNumber,
              }));
            }}
          />
        ) : undefined
      }
    >
      {!episodes || episodesLoading ? (
        <View style={styles.loaderWrap}>
          <Loader />
        </View>
      ) : (
        <FlatList
          data={episodeCards}
          keyExtractor={(card) => card.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item: card }) => {
            const episode = episodeById.get(card.id);
            const isCurrent = card.id === item.Id;
            const isWatched = Boolean(episode?.UserData?.Played);
            const playedPct = episode?.UserData?.PlayedPercentage ?? 0;
            const epLabel =
              typeof episode?.IndexNumber === "number"
                ? `E${episode.IndexNumber}`
                : null;

            return (
              <Pressable
                onPress={() => {
                  if (episode) goToItem(episode);
                }}
                style={({ pressed }) => [
                  styles.row,
                  isCurrent && styles.rowCurrent,
                  pressed && styles.rowPressed,
                ]}
              >
                <View style={styles.thumbWrap}>
                  {card.imageUrl ? (
                    <Image
                      source={{ uri: card.imageUrl }}
                      style={styles.thumb}
                      contentFit='cover'
                    />
                  ) : (
                    <View style={[styles.thumb, styles.thumbPlaceholder]}>
                      <Ionicons
                        name='film-outline'
                        size={20}
                        color={PLAYER_THEME.TEXT_SECONDARY}
                      />
                    </View>
                  )}
                  {isCurrent && (
                    <View style={styles.playingBadge}>
                      <Ionicons name='play' size={10} color='#101114' />
                    </View>
                  )}
                  {!isCurrent && isWatched && (
                    <View style={styles.watchedBadge}>
                      <Ionicons name='checkmark' size={11} color='#FFFFFF' />
                    </View>
                  )}
                  {playedPct > 0 && playedPct < 98 && (
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${Math.min(100, playedPct)}%` },
                        ]}
                      />
                    </View>
                  )}
                </View>
                <View style={styles.meta}>
                  <View style={styles.titleRow}>
                    {epLabel ? (
                      <Text
                        style={[
                          styles.epNumber,
                          isCurrent && styles.epNumberCurrent,
                        ]}
                      >
                        {epLabel}
                      </Text>
                    ) : null}
                    <Text
                      style={[
                        styles.epTitle,
                        isCurrent && styles.epTitleCurrent,
                      ]}
                      numberOfLines={1}
                    >
                      {episode?.Name ?? card.title}
                    </Text>
                  </View>
                  {card.detail ? (
                    <Text style={styles.epDetail} numberOfLines={1}>
                      {card.detail}
                    </Text>
                  ) : null}
                  {episode?.Overview ? (
                    <Text style={styles.epOverview} numberOfLines={2}>
                      {episode.Overview}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </PlayerSideDrawer>
  );
};

const styles = StyleSheet.create({
  loaderWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    minHeight: 160,
  },
  listContent: {
    padding: 10,
    gap: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 8,
    borderRadius: 12,
  },
  rowCurrent: {
    backgroundColor: PLAYER_THEME.POPOVER_ROW_SELECTED,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PLAYER_THEME.BORDER,
  },
  rowPressed: {
    backgroundColor: PLAYER_THEME.POPOVER_ROW_PRESSED,
  },
  thumbWrap: {
    width: 96,
    height: 54,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.06)",
    position: "relative",
  },
  thumb: {
    width: "100%",
    height: "100%",
  },
  thumbPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  playingBadge: {
    position: "absolute",
    top: 4,
    left: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  watchedBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "rgba(18, 22, 29, 0.8)",
    alignItems: "center",
    justifyContent: "center",
  },
  progressTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#FFFFFF",
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  epNumber: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 11.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  epNumberCurrent: {
    color: PLAYER_THEME.ACCENT,
  },
  epTitle: {
    color: PLAYER_THEME.TEXT_PRIMARY,
    fontSize: 13.5,
    fontWeight: "500",
    flex: 1,
  },
  epTitleCurrent: {
    fontWeight: "700",
  },
  epDetail: {
    color: PLAYER_THEME.TEXT_SECONDARY,
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  epOverview: {
    color: "rgba(187, 193, 201, 0.72)",
    fontSize: 11,
    lineHeight: 15,
  },
});
