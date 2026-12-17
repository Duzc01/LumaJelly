import { Ionicons } from "@expo/vector-icons";
import {
  type BaseItemDto,
  ItemFields,
} from "@jellyfin/sdk/lib/generated-client/models";
import { getLibraryApi } from "@jellyfin/sdk/lib/utils/api";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import {
  buildItemCards,
  type CardData,
  type CardKind,
} from "@/components/cards/CardData";
import { CardRow } from "@/components/cards/CardRow";
import { Text } from "@/components/common/Text";
import { LoadingSkeleton } from "@/components/search/LoadingSkeleton";
import {
  type SearchCategory,
  SearchFilterChips,
  type SearchFilterOption,
} from "@/components/search/SearchFilterChips";
import {
  type LibrarySort,
  type SortOrder,
  sortLibraryResults,
} from "@/components/search/searchSort";
import { HillsTheme } from "@/constants/Colors";
import { SEARCH_RESULT_LIMIT } from "@/constants/Search";
import {
  ALL_SERVERS_FILTER,
  type FederatedItem,
  fetchAcrossServers,
  filterFederatedItemsByServer,
  type ServerSession,
} from "@/utils/multiServer";

interface Props {
  query: string;
  servers: ServerSession[];
  serverFilter: string;
  selectedCategories: SearchCategory[];
  onToggleCategory: (category: SearchCategory) => void;
  sort: LibrarySort;
  order: SortOrder;
  onPressEntry: (entry: FederatedItem) => void;
}

const buildFederatedCards = (
  entries: FederatedItem[],
  kind: CardKind,
  entryMap: Map<string, FederatedItem>,
): CardData[] => {
  const cards: CardData[] = [];
  for (const entry of entries) {
    const [card] = buildItemCards([entry.item], {
      api: entry.server.api,
      kind,
    });
    if (!card) continue;
    cards.push({ ...card, id: entry.compositeId });
    entryMap.set(entry.compositeId, entry);
  }
  return cards;
};

const sortEntries = (
  entries: FederatedItem[],
  sort: LibrarySort,
  order: SortOrder,
): FederatedItem[] => {
  if (sort === "Relevance" || entries.length <= 1) return entries;
  const byItem = new Map<BaseItemDto, FederatedItem>();
  for (const entry of entries) byItem.set(entry.item, entry);
  const sorted = sortLibraryResults(
    entries.map((entry) => entry.item),
    sort,
    order,
  );
  return (sorted ?? [])
    .map((item) => byItem.get(item))
    .filter((entry): entry is FederatedItem => Boolean(entry));
};

export const FederatedSearchResults: React.FC<Props> = ({
  query,
  servers,
  serverFilter,
  selectedCategories,
  onToggleCategory,
  sort,
  order,
  onPressEntry,
}) => {
  const { t } = useTranslation();
  const serverKeysSignature = useMemo(
    () => servers.map((server) => server.key).join("|"),
    [servers],
  );

  const searchQuery = useQuery({
    queryKey: ["search", "federated", query, serverKeysSignature],
    queryFn: async ({ signal }) => {
      if (!query || servers.length === 0) return [];
      return fetchAcrossServers(servers, async (server) => {
        const response = await getLibraryApi(server.api).getItems(
          {
            searchTerm: query,
            limit: SEARCH_RESULT_LIMIT,
            includeItemTypes: ["Movie", "Series", "Episode", "BoxSet"],
            recursive: true,
            userId: server.userId,
            fields: [ItemFields.DateCreated],
          },
          { signal },
        );
        return (response.data.Items as BaseItemDto[]) ?? [];
      });
    },
    enabled: query.length > 0 && servers.length > 0,
  });

  const visibleEntries = useMemo(
    () => filterFederatedItemsByServer(searchQuery.data ?? [], serverFilter),
    [searchQuery.data, serverFilter],
  );

  const grouped = useMemo(() => {
    const movies: FederatedItem[] = [];
    const series: FederatedItem[] = [];
    const episodes: FederatedItem[] = [];
    const collections: FederatedItem[] = [];

    for (const entry of visibleEntries) {
      if (entry.item.Type === "Movie") movies.push(entry);
      else if (entry.item.Type === "Series") series.push(entry);
      else if (entry.item.Type === "Episode") episodes.push(entry);
      else if (entry.item.Type === "BoxSet") collections.push(entry);
    }

    return {
      movies: sortEntries(movies, sort, order),
      series: sortEntries(series, sort, order),
      episodes: sortEntries(episodes, sort, order),
      collections: sortEntries(collections, sort, order),
    };
  }, [order, sort, visibleEntries]);

  const { movieCards, seriesCards, episodeCards, collectionCards, entryMap } =
    useMemo(() => {
      const map = new Map<string, FederatedItem>();
      return {
        movieCards: buildFederatedCards(grouped.movies, "portrait", map),
        seriesCards: buildFederatedCards(grouped.series, "portrait", map),
        episodeCards: buildFederatedCards(grouped.episodes, "wide", map),
        collectionCards: buildFederatedCards(
          grouped.collections,
          "portrait",
          map,
        ),
        entryMap: map,
      };
    }, [grouped]);

  const showServerBadge =
    servers.length > 1 && serverFilter === ALL_SERVERS_FILTER;

  const cardSlots = useMemo(() => {
    if (!showServerBadge) return undefined;
    return {
      overlay: (card: CardData) => {
        const entry = entryMap.get(card.id);
        if (!entry) return null;
        const topOffset =
          card.mediaBadges && card.mediaBadges.length > 0 ? 26 : 6;
        return (
          <View
            pointerEvents='none'
            style={[styles.serverBadge, { top: topOffset }]}
          >
            <Ionicons
              name='server-outline'
              size={9}
              color={HillsTheme.textPrimary}
            />
            <Text style={styles.serverBadgeText} numberOfLines={1}>
              {entry.server.serverName}
            </Text>
          </View>
        );
      },
    };
  }, [entryMap, showServerBadge]);

  const handlePressId = useCallback(
    (id: string) => {
      const entry = entryMap.get(id);
      if (entry) onPressEntry(entry);
    },
    [entryMap, onPressEntry],
  );

  const filterOptions: SearchFilterOption[] = useMemo(
    () => [
      {
        id: "movies",
        label: t("search.movies"),
        count: grouped.movies.length,
      },
      {
        id: "series",
        label: t("search.series"),
        count: grouped.series.length,
      },
      {
        id: "episodes",
        label: t("search.episodes"),
        count: grouped.episodes.length,
      },
      {
        id: "collections",
        label: t("search.collections"),
        count: grouped.collections.length,
      },
    ],
    [grouped, t],
  );

  const showCategory = (category: SearchCategory) =>
    selectedCategories.length === 0 || selectedCategories.includes(category);

  const noResults =
    !searchQuery.isFetching && visibleEntries.length === 0 && query.length > 0;

  return (
    <View testID='federated-search-results'>
      {!searchQuery.isFetching && visibleEntries.length > 0 && (
        <SearchFilterChips
          options={filterOptions}
          selected={selectedCategories}
          onToggle={onToggleCategory}
        />
      )}

      <View className='mt-2'>
        <LoadingSkeleton isLoading={searchQuery.isFetching} />
      </View>

      {!searchQuery.isFetching && (
        <View>
          {showCategory("movies") && (
            <CardRow
              title={t("search.movies")}
              cards={movieCards}
              kind='portrait'
              slots={cardSlots}
              onPressId={handlePressId}
              hideIfEmpty
            />
          )}
          {showCategory("series") && (
            <CardRow
              title={t("search.series")}
              cards={seriesCards}
              kind='portrait'
              slots={cardSlots}
              onPressId={handlePressId}
              hideIfEmpty
            />
          )}
          {showCategory("episodes") && (
            <CardRow
              title={t("search.episodes")}
              cards={episodeCards}
              kind='wide'
              slots={cardSlots}
              onPressId={handlePressId}
              hideIfEmpty
            />
          )}
          {showCategory("collections") && (
            <CardRow
              title={t("search.collections")}
              cards={collectionCards}
              kind='portrait'
              slots={cardSlots}
              onPressId={handlePressId}
              hideIfEmpty
            />
          )}
        </View>
      )}

      {noResults && (
        <View>
          <Text className='text-center text-lg font-bold mt-4'>
            {t("search.no_results_found_for")}
          </Text>
          <Text
            className='text-xs text-center mt-1'
            style={{ color: HillsTheme.accent }}
          >
            "{query}"
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  serverBadge: {
    position: "absolute",
    left: 6,
    maxWidth: "82%",
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
    backgroundColor: "rgba(16, 17, 20, 0.78)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.18)",
  },
  serverBadgeText: {
    fontSize: 9,
    fontWeight: "600",
    color: HillsTheme.textPrimary,
    flexShrink: 1,
  },
});
