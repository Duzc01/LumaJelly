import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { getShowApi } from "@jellyfin/sdk/lib/utils/api";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { atom, useAtom } from "jotai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { CardArtwork } from "@/components/cards/CardArtwork";
import { EpisodeGridSheet } from "@/components/series/EpisodeGridSheet";
import {
  SeasonDropdown,
  type SeasonIndexState,
} from "@/components/series/SeasonDropdown";
import { SyncPlayQueueButton } from "@/components/syncplay/SyncPlayQueueButton";
import { HillsTheme } from "@/constants/Colors";
import { useEpisodeAirLabels } from "@/hooks/useEpisodeAirLabels";
import { useSeerrSeriesRequest } from "@/hooks/useSeerrSeriesRequest";
import { useDownload } from "@/providers/DownloadProvider";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import {
  buildOfflineSeasons,
  downloadsKeyPart,
  getDownloadedEpisodesForSeason,
  keepThroughDownloadRefresh,
} from "@/utils/downloads/offline-series";
import { seasonLabel } from "@/utils/seasonLabel";
import {
  findRememberedSeason,
  replacementSeason,
} from "@/utils/seasonSelection";
import { runtimeTicksToSeconds } from "@/utils/time";
import { buildItemCards, CARD_LAYOUTS, type CardData } from "../cards/CardData";
import { CardPill } from "../cards/CardPill";
import { useItemCardBehavior } from "../cards/useItemCardBehavior";
import {
  SeasonDownloadedIcon,
  SeasonDownloadIcon,
} from "../common/DownloadIcons";
import { Text } from "../common/Text";
import { DownloadItems, DownloadSingleItem } from "../DownloadItem";
import { Loader } from "../Loader";
import { PlayedStatus } from "../PlayedStatus";
import { episodeRowState } from "./episodeRowState";

type Props = {
  item: BaseItemDto;
  initialSeasonIndex?: number;
  selectedEpisodeId?: string | null;
  onSelectEpisode?: (episode: BaseItemDto) => void;
  onPlayEpisode?: (episode: BaseItemDto) => void;
};

export const seasonIndexAtom = atom<SeasonIndexState>({});

const EPISODE_CARD_WIDTH = 168;
const EPISODE_CARD_ASPECT_RATIO = 16 / 9;
const EPISODE_FRAME_BORDER_WIDTH = 2;
// artworkFrame uses border-box sizing inside EPISODE_CARD_WIDTH, so the
// artwork must subtract both horizontal borders to avoid covering the right
// edge of the selection ring.
const EPISODE_ARTWORK_WIDTH =
  EPISODE_CARD_WIDTH - EPISODE_FRAME_BORDER_WIDTH * 2;
const EPISODE_ARTWORK_HEIGHT = Math.round(
  EPISODE_ARTWORK_WIDTH / EPISODE_CARD_ASPECT_RATIO,
);
const EPISODE_FRAME_HEIGHT =
  EPISODE_ARTWORK_HEIGHT + EPISODE_FRAME_BORDER_WIDTH * 2;
const EPISODE_CARD_GAP = 10;
const EPISODE_CARD_STRIDE = EPISODE_CARD_WIDTH + EPISODE_CARD_GAP;
const EPISODE_LIST_HORIZONTAL_PADDING = 16;
const EPISODE_LOADING_HEIGHT = 160;

const EpisodeHorizontalCard: React.FC<{
  card: CardData;
  episode?: BaseItemDto;
  availability?: string | null;
  isOffline: boolean;
  isSelected?: boolean;
  onPress: () => void;
  onPlayPress?: () => void;
  onLongPress?: () => void;
}> = ({
  card,
  episode,
  availability,
  isOffline,
  isSelected = false,
  onPress,
  onPlayPress,
  onLongPress,
}) => {
  const overview = episode?.Overview;
  const { t } = useTranslation();
  return (
    <TouchableOpacity
      testID={`season-episode-card-${card.id}`}
      activeOpacity={0.85}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityState={{ selected: isSelected }}
      style={[styles.episodeCard, { opacity: card.dimmed ? 0.5 : 1 }]}
    >
      <View
        style={[styles.artworkFrame, isSelected && styles.artworkFrameSelected]}
      >
        <CardArtwork
          card={card}
          width={EPISODE_ARTWORK_WIDTH}
          height={EPISODE_ARTWORK_HEIGHT}
          cornerRadius={CARD_LAYOUTS.wide.cornerRadius}
          edgeProgress
          overlay={availability ? <CardPill label={availability} /> : null}
        />
        {onPlayPress && !availability ? (
          <TouchableOpacity
            testID={`season-episode-play-${card.id}`}
            accessibilityRole='button'
            accessibilityLabel={t("player.play")}
            activeOpacity={0.8}
            hitSlop={6}
            onPress={(event) => {
              event.stopPropagation?.();
              onPlayPress();
            }}
            style={[
              styles.cardPlayButton,
              isSelected && styles.cardPlayButtonSelected,
            ]}
          >
            <Ionicons
              name='play'
              size={14}
              color={
                isSelected
                  ? HillsTheme.accentForeground
                  : HillsTheme.textPrimary
              }
              style={styles.cardPlayIcon}
            />
          </TouchableOpacity>
        ) : null}
      </View>
      <View style={styles.episodeMetaRow}>
        <View style={styles.episodeTextCol}>
          <Text
            numberOfLines={1}
            style={[
              styles.episodeTitle,
              isSelected && styles.episodeTitleSelected,
            ]}
          >
            {card.title}
          </Text>
          {(card.subtitle || card.detail) && (
            <Text numberOfLines={1} style={styles.episodeSubline}>
              {[card.subtitle, card.detail].filter(Boolean).join(" · ")}
            </Text>
          )}
        </View>
        {!isOffline && episode && !availability ? (
          <View style={styles.episodeDownload}>
            <DownloadSingleItem item={episode} />
          </View>
        ) : null}
      </View>
      {overview ? (
        <Text numberOfLines={1} style={styles.episodeOverview}>
          {overview}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
};

export const SeasonPicker: React.FC<Props> = ({
  item,
  initialSeasonIndex,
  selectedEpisodeId,
  onSelectEpisode,
  onPlayEpisode,
}) => {
  const [api] = useAtom(apiAtom);
  const [user] = useAtom(userAtom);
  const [seasonIndexState, setSeasonIndexState] = useAtom(seasonIndexAtom);
  const { t } = useTranslation();
  const isOffline = useOfflineMode();
  const requestMore = useSeerrSeriesRequest(item);
  const { getDownloadedItems, refreshKey } = useDownload();
  const [episodeSheetOpen, setEpisodeSheetOpen] = useState(false);
  const episodesListRef = useRef<FlatList<CardData>>(null);
  const lastScrolledKeyRef = useRef<string | null>(null);

  const seasonIndex = useMemo(
    () => seasonIndexState[item.Id ?? ""],
    [item, seasonIndexState],
  );

  const seasonsKey = [
    "seasons",
    item.Id,
    isOffline,
    downloadsKeyPart(isOffline, refreshKey),
  ];
  const seasonsQuery = useQuery({
    queryKey: seasonsKey,
    placeholderData: keepThroughDownloadRefresh(seasonsKey),
    queryFn: async () => {
      if (isOffline) {
        return buildOfflineSeasons(getDownloadedItems(), item.Id!);
      }

      if (!api || !user?.Id || !item.Id) return [];
      const response = await getShowApi(api).getSeasons({
        seriesId: item.Id,
        userId: user.Id,
        fields: [
          "ItemCounts",
          "PrimaryImageAspectRatio",
          "CanDelete",
          "MediaSourceCount",
        ],
      });

      return response.data.Items || [];
    },
    staleTime: isOffline ? Infinity : 60,
    enabled: isOffline || (!!api && !!user?.Id && !!item.Id),
  });
  const { data: seasons = [] } = seasonsQuery;

  // The remembered season can go away under the page: offline, deleting its
  // last downloaded episode removes it from the list. SeasonDropdown only
  // picks a season while none is remembered, so without this the page stays
  // on a season it can no longer show.
  useEffect(() => {
    if (!item.Id) return;
    const replacement = replacementSeason(seasons, seasonIndex);
    if (replacement === undefined) return;
    setSeasonIndexState((prev) => ({ ...prev, [item.Id!]: replacement }));
  }, [item.Id, seasons, seasonIndex, setSeasonIndexState]);

  const selectedSeasonId: string | null = useMemo(
    () => findRememberedSeason(seasons, seasonIndex)?.Id ?? null,
    [seasons, seasonIndex],
  );

  const selectedSeasonTitle = useMemo(() => {
    if (seasonIndex === undefined || seasonIndex === null) return null;
    return seasonLabel(
      t,
      findRememberedSeason(seasons, seasonIndex)?.Name,
      seasonIndex,
    );
  }, [seasons, seasonIndex, t]);

  // For offline mode, we use season index number instead of ID
  const selectedSeasonNumber = useMemo(() => {
    if (!isOffline) return null;
    return findRememberedSeason(seasons, seasonIndex)?.IndexNumber ?? null;
  }, [isOffline, seasons, seasonIndex]);

  const episodesKey = [
    "episodes",
    item.Id,
    isOffline ? selectedSeasonNumber : selectedSeasonId,
    isOffline,
    downloadsKeyPart(isOffline, refreshKey),
  ];
  const episodesQuery = useQuery({
    queryKey: episodesKey,
    placeholderData: keepThroughDownloadRefresh(episodesKey),
    queryFn: async () => {
      if (isOffline) {
        return getDownloadedEpisodesForSeason(
          getDownloadedItems(),
          item.Id!,
          selectedSeasonNumber!,
        );
      }

      if (!api || !user?.Id || !item.Id || !selectedSeasonId) {
        return [];
      }

      const res = await getShowApi(api).getEpisodes({
        seriesId: item.Id,
        userId: user.Id,
        seasonId: selectedSeasonId,
        enableUserData: true,
        fields: ["MediaSources", "MediaStreams", "Overview", "Trickplay"],
      });

      if (res.data.TotalRecordCount === 0)
        console.warn(
          "No episodes found for season with ID ~",
          selectedSeasonId,
        );

      return res.data.Items;
    },
    staleTime: isOffline ? Infinity : 0,
    enabled: isOffline
      ? !!item.Id && selectedSeasonNumber !== null
      : !!api && !!user?.Id && !!item.Id && !!selectedSeasonId,
  });
  const { data: episodes } = episodesQuery;
  // SeasonDropdown picks the default season in an effect, a render after the
  // seasons arrive: until a season is on screen, its episodes are not asked for.
  const awaitingSeason =
    seasons.length > 0 &&
    (isOffline ? selectedSeasonNumber === null : selectedSeasonId === null);
  const episodeRow = episodeRowState(
    seasonsQuery,
    episodesQuery,
    awaitingSeason,
  );

  const episodeById = useMemo(
    () => new Map((episodes ?? []).map((e) => [e.Id, e])),
    [episodes],
  );

  const handleSelectSeason = useCallback(
    (season: BaseItemDto) => {
      if (!item.Id) return;
      setSeasonIndexState((prev) => ({
        ...prev,
        [item.Id!]: season.IndexNumber ?? season.Name,
      }));
    },
    [item.Id, setSeasonIndexState],
  );

  // The shared card, plus the runtime line a season list wants. Episodes here
  // keep their own still rather than the series poster.
  const episodeCards = useMemo(() => {
    const base = buildItemCards(episodes ?? [], {
      api,
      kind: "wide",
      useEpisodePoster: true,
    });
    return base.map((card) => ({
      ...card,
      detail: runtimeTicksToSeconds(episodeById.get(card.id)?.RunTimeTicks),
    }));
  }, [episodes, api, episodeById]);

  const { cards, handlePress, handleLongPress, actionSheet } =
    useItemCardBehavior({
      items: episodes ?? [],
      cards: episodeCards,
      kind: "wide",
      // The rows this replaced were TouchableItemRouters, which carried it.
      enableActionSheet: true,
    });

  const { availabilityLabel } = useEpisodeAirLabels();

  const scrollToEpisodeIndex = useCallback(
    (index: number, animated: boolean) => {
      if (index < 0) return;
      episodesListRef.current?.scrollToOffset({
        offset: index * EPISODE_CARD_STRIDE,
        animated,
      });
    },
    [],
  );

  useEffect(() => {
    if (!selectedEpisodeId || cards.length === 0) return;
    const targetIndex = cards.findIndex(
      (card) => card.id === selectedEpisodeId,
    );
    if (targetIndex < 0) return;
    const scrollKey = `${selectedSeasonId ?? selectedSeasonNumber ?? ""}:${selectedEpisodeId}`;
    if (lastScrolledKeyRef.current === scrollKey) return;
    const animated = lastScrolledKeyRef.current !== null;
    lastScrolledKeyRef.current = scrollKey;
    scrollToEpisodeIndex(targetIndex, animated);
  }, [
    cards,
    scrollToEpisodeIndex,
    selectedEpisodeId,
    selectedSeasonId,
    selectedSeasonNumber,
  ]);

  const handleSelectEpisodeFromGrid = useCallback(
    (episode: BaseItemDto) => {
      if (episode.Id) {
        const targetIndex = cards.findIndex((card) => card.id === episode.Id);
        if (targetIndex >= 0) {
          lastScrolledKeyRef.current = `${selectedSeasonId ?? selectedSeasonNumber ?? ""}:${episode.Id}`;
          scrollToEpisodeIndex(targetIndex, true);
        }
      }
      if (onSelectEpisode) {
        onSelectEpisode(episode);
      } else if (episode.Id) {
        handlePress(episode.Id);
      }
    },
    [
      cards,
      handlePress,
      onSelectEpisode,
      scrollToEpisodeIndex,
      selectedSeasonId,
      selectedSeasonNumber,
    ],
  );

  const isEpisodeUnavailable = useCallback(
    (episode: BaseItemDto) => Boolean(availabilityLabel(episode)),
    [availabilityLabel],
  );

  const getEpisodeItemLayout = useCallback(
    (_data: ArrayLike<CardData> | null | undefined, index: number) => ({
      length: EPISODE_CARD_WIDTH,
      offset: EPISODE_LIST_HORIZONTAL_PADDING + index * EPISODE_CARD_STRIDE,
      index,
    }),
    [],
  );

  const handleEpisodePress = useCallback(
    (cardId: string, episode?: BaseItemDto) => {
      if (!episode || (!onSelectEpisode && !onPlayEpisode)) {
        handlePress(cardId);
        return;
      }
      const isUnavailable = Boolean(availabilityLabel(episode));
      if (
        selectedEpisodeId &&
        episode.Id === selectedEpisodeId &&
        onPlayEpisode &&
        !isUnavailable
      ) {
        onPlayEpisode(episode);
        return;
      }
      if (onSelectEpisode) {
        onSelectEpisode(episode);
        return;
      }
      if (onPlayEpisode && !isUnavailable) {
        onPlayEpisode(episode);
      }
    },
    [
      availabilityLabel,
      handlePress,
      onPlayEpisode,
      onSelectEpisode,
      selectedEpisodeId,
    ],
  );

  const renderEpisodeItem = useCallback(
    ({ item: card }: { item: CardData }) => {
      const episode = episodeById.get(card.id);
      const isSelected = Boolean(
        selectedEpisodeId && card.id === selectedEpisodeId,
      );
      return (
        <EpisodeHorizontalCard
          card={card}
          episode={episode}
          availability={availabilityLabel(episode)}
          isOffline={isOffline}
          isSelected={isSelected}
          onPress={() => handleEpisodePress(card.id, episode)}
          onPlayPress={
            episode && onPlayEpisode ? () => onPlayEpisode(episode) : undefined
          }
          onLongPress={
            handleLongPress ? () => handleLongPress(card.id) : undefined
          }
        />
      );
    },
    [
      availabilityLabel,
      episodeById,
      handleEpisodePress,
      handleLongPress,
      isOffline,
      onPlayEpisode,
      selectedEpisodeId,
    ],
  );

  return (
    <View style={styles.container}>
      <View
        className='flex flex-row flex-wrap justify-start items-center px-4'
        style={{ gap: 8 }}
      >
        <SeasonDropdown
          item={item}
          seasons={seasons}
          initialSeasonIndex={initialSeasonIndex}
          state={seasonIndexState}
          onSelect={handleSelectSeason}
        />
        {!Platform.isTV && (episodes?.length ?? 0) > 0 ? (
          <TouchableOpacity
            testID='season-quick-episode-picker-button'
            accessibilityRole='button'
            accessibilityLabel={t("item_card.select_episode")}
            activeOpacity={0.75}
            onPress={() => setEpisodeSheetOpen(true)}
            style={styles.quickEpisodeButton}
          >
            <Ionicons
              name='grid-outline'
              size={17}
              color={HillsTheme.textPrimary}
            />
          </TouchableOpacity>
        ) : null}
        {episodes?.length && !isOffline ? (
          <View className='flex flex-row items-center' style={{ gap: 8 }}>
            <DownloadItems
              title={t("item_card.download.download_season")}
              items={episodes || []}
              MissingDownloadIconComponent={SeasonDownloadIcon}
              DownloadedIconComponent={SeasonDownloadedIcon}
            />
            <PlayedStatus items={episodes || []} />
            <SyncPlayQueueButton items={episodes || []} variant='icon' />
          </View>
        ) : null}
        {requestMore && (
          <TouchableOpacity
            onPress={requestMore}
            accessibilityRole='button'
            accessibilityLabel={t("seerr.request_more")}
            className='ml-auto flex-row items-center px-2'
            style={{ minHeight: 44 }}
          >
            <Image
              source={require("@/assets/icons/seerr-logo.svg")}
              style={{ width: 18, height: 18 }}
            />
            <Text numberOfLines={1} className='ml-1.5 text-xs font-semibold'>
              {t("seerr.request_more")}
            </Text>
          </TouchableOpacity>
        )}
      </View>
      <View style={styles.episodesWrap}>
        {episodeRow === "loading" ? (
          <View
            testID='season-episodes-loading'
            style={{ minHeight: EPISODE_LOADING_HEIGHT }}
            className='flex flex-col items-center justify-center'
          >
            <Loader />
          </View>
        ) : cards.length > 0 ? (
          <FlatList
            ref={episodesListRef}
            testID='season-episodes-horizontal-list'
            data={cards}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(card) => card.id}
            getItemLayout={getEpisodeItemLayout}
            contentContainerStyle={styles.episodesListContent}
            ItemSeparatorComponent={() => (
              <View style={{ width: EPISODE_CARD_GAP }} />
            )}
            snapToInterval={EPISODE_CARD_STRIDE}
            snapToAlignment='start'
            decelerationRate='fast'
            renderItem={renderEpisodeItem}
          />
        ) : null}
        {episodeRow !== "loading" && (episodes?.length || 0) === 0 ? (
          <View className='px-4 flex flex-col'>
            <Text className='text-neutral-500'>
              {episodeRow === "failed"
                ? t("item_card.episodes_load_failed")
                : t("item_card.no_episodes_for_this_season")}
            </Text>
          </View>
        ) : null}
      </View>
      <EpisodeGridSheet
        visible={episodeSheetOpen}
        onClose={() => setEpisodeSheetOpen(false)}
        seasonTitle={selectedSeasonTitle}
        episodes={episodes ?? []}
        selectedEpisodeId={selectedEpisodeId}
        isUnavailable={isEpisodeUnavailable}
        onSelectEpisode={handleSelectEpisodeFromGrid}
      />
      {actionSheet}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 4,
  },
  quickEpisodeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: HillsTheme.border,
  },
  episodesWrap: {
    marginTop: 12,
  },
  episodesListContent: {
    paddingHorizontal: EPISODE_LIST_HORIZONTAL_PADDING,
  },
  episodeCard: {
    width: EPISODE_CARD_WIDTH,
  },
  artworkFrame: {
    position: "relative",
    width: EPISODE_CARD_WIDTH,
    height: EPISODE_FRAME_HEIGHT,
    borderRadius: CARD_LAYOUTS.wide.cornerRadius + EPISODE_FRAME_BORDER_WIDTH,
    borderWidth: EPISODE_FRAME_BORDER_WIDTH,
    borderColor: "transparent",
    overflow: "hidden",
  },
  artworkFrameSelected: {
    borderColor: HillsTheme.accent,
  },
  cardPlayButton: {
    position: "absolute",
    right: 7,
    bottom: 9,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(16, 17, 20, 0.78)",
    borderWidth: 0.75,
    borderColor: "rgba(255, 255, 255, 0.24)",
  },
  cardPlayButtonSelected: {
    backgroundColor: HillsTheme.accent,
    borderColor: HillsTheme.accent,
  },
  cardPlayIcon: {
    marginLeft: 1.5,
  },
  episodeMetaRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginTop: 6,
    gap: 4,
  },
  episodeTextCol: {
    flex: 1,
  },
  episodeTitle: {
    color: HillsTheme.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 17,
  },
  episodeTitleSelected: {
    color: HillsTheme.accent,
    fontWeight: "700",
  },
  episodeSubline: {
    color: HillsTheme.textSecondary,
    fontSize: 11,
    fontWeight: "500",
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  episodeDownload: {
    marginTop: -2,
  },
  episodeOverview: {
    color: HillsTheme.textMuted,
    fontSize: 11,
    lineHeight: 15,
    marginTop: 3,
  },
});
