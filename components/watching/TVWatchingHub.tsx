import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { getLibraryApi } from "@jellyfin/sdk/lib/utils/api";
import { useQuery } from "@tanstack/react-query";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  Platform,
  TVFocusGuideView,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "@/components/common/Text";
import type { FavoritesMediaFilter } from "@/components/home/Favorites";
import { Loader } from "@/components/Loader";
import { TVButton } from "@/components/tv/TVButton";
import { TVPosterCard } from "@/components/tv/TVPosterCard";
import { TVTabButton } from "@/components/tv/TVTabButton";
import type { WatchingSegmentKey } from "@/components/watching/WatchingSegmentCapsule";
import { HillsTheme } from "@/constants/Colors";
import {
  getTVContentTop,
  getTVGridLayout,
  useScaledTVSizes,
} from "@/constants/TVSizes";
import { useScaledTVTypography } from "@/constants/TVTypography";
import useRouter from "@/hooks/useAppRouter";
import { useMultiServerSessions } from "@/hooks/useMultiServerSessions";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useTVItemActionModal } from "@/hooks/useTVItemActionModal";
import { useTVOptionModal } from "@/hooks/useTVOptionModal";
import type { TVOptionItem } from "@/utils/atoms/tvOptionModal";
import { eventBus } from "@/utils/eventBus";
import { resolveItemImageUrl } from "@/utils/jellyfin/image/getItemImageUrl";
import {
  getContinueWatching,
  lastPlayedTime,
} from "@/utils/library/continueWatching";
import {
  ALL_SERVERS_FILTER,
  type FederatedItem,
  fetchAcrossServers,
  filterFederatedItemsByServer,
} from "@/utils/multiServer";
import { scaleSize } from "@/utils/scaleSize";

const WATCHING_LIST_LIMIT = 40;
const WATCHING_FAVORITES_LIMIT = 100;
const HORIZONTAL_PADDING = scaleSize(60);
const GRID_GAP = scaleSize(24);

const deduplicateById = (items: BaseItemDto[]): BaseItemDto[] => {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (!item.Id || seen.has(item.Id)) return false;
    seen.add(item.Id);
    return true;
  });
};

const matchesMediaFilter = (
  item: BaseItemDto,
  filter: FavoritesMediaFilter,
): boolean => {
  if (filter === "all") return true;
  if (filter === "movie") {
    return (
      item.Type === "Movie" || item.Type === "Video" || item.Type === "BoxSet"
    );
  }
  return item.Type === "Episode" || item.Type === "Series";
};

export const TVWatchingHub: React.FC = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const typography = useScaledTVTypography();
  const sizes = useScaledTVSizes();
  const { servers, hasMultipleServers, openServerItem } =
    useMultiServerSessions();
  const { showItemActions } = useTVItemActionModal();
  const { showOptions } = useTVOptionModal();

  const [activeSegment, setActiveSegment] =
    useState<WatchingSegmentKey>("continue");
  const [mediaFilter, setMediaFilter] = useState<FavoritesMediaFilter>("all");
  const [serverFilter, setServerFilter] = useState<string>(ALL_SERVERS_FILTER);
  const listRef =
    useRef<FlatList<{ items: FederatedItem[]; isShortFinalRow: boolean }>>(
      null,
    );

  const hasSession = servers.length > 0;
  const serverKeysSignature = useMemo(
    () => servers.map((server) => server.key).join("|"),
    [servers],
  );

  useEffect(() => {
    if (
      serverFilter !== ALL_SERVERS_FILTER &&
      !servers.some((server) => server.key === serverFilter)
    ) {
      setServerFilter(ALL_SERVERS_FILTER);
    }
  }, [serverFilter, servers]);

  useEffect(() => {
    const unsubscribe = eventBus.on("scrollToTop", () => {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const continueQuery = useQuery({
    queryKey: ["resumeItems", "watching", serverKeysSignature],
    queryFn: async () => {
      const entries = await fetchAcrossServers(servers, (server) =>
        getContinueWatching(server.api, server.userId, WATCHING_LIST_LIMIT),
      );
      return entries.sort(
        (left, right) => lastPlayedTime(right.item) - lastPlayedTime(left.item),
      );
    },
    enabled: hasSession,
    staleTime: 60 * 1000,
  });

  const favoritesQuery = useQuery({
    queryKey: ["watching", "favorites", serverKeysSignature],
    queryFn: async () => {
      if (servers.length === 0) return [];
      return fetchAcrossServers(servers, async (server) => {
        const response = await getLibraryApi(server.api).getItems({
          userId: server.userId,
          sortBy: ["SeriesSortName", "SortName"],
          sortOrder: ["Ascending"],
          filters: ["IsFavorite"],
          recursive: true,
          fields: ["PrimaryImageAspectRatio", "MediaSources"],
          enableImageTypes: ["Primary", "Backdrop", "Thumb"],
          includeItemTypes: [
            "Movie",
            "Series",
            "Episode",
            "Video",
            "BoxSet",
            "Playlist",
          ],
          collapseBoxSetItems: false,
          excludeLocationTypes: ["Virtual"],
          enableTotalRecordCount: false,
          startIndex: 0,
          limit: WATCHING_FAVORITES_LIMIT,
        });
        return deduplicateById(response.data.Items ?? []);
      });
    },
    enabled: hasSession && activeSegment === "favorites",
    staleTime: 60 * 1000,
  });

  const activeEntries = useMemo(() => {
    const source =
      activeSegment === "continue"
        ? (continueQuery.data ?? [])
        : (favoritesQuery.data ?? []);
    return filterFederatedItemsByServer(source, serverFilter).filter((entry) =>
      matchesMediaFilter(entry.item, mediaFilter),
    );
  }, [
    activeSegment,
    continueQuery.data,
    favoritesQuery.data,
    mediaFilter,
    serverFilter,
  ]);

  const isLoading =
    activeSegment === "continue"
      ? continueQuery.isLoading
      : favoritesQuery.isLoading;

  const mediaFilterLabel = useMemo(() => {
    if (mediaFilter === "movie") return t("search.movies");
    if (mediaFilter === "tv") return t("home.hero.tv_shows");
    return t("library.filters.all");
  }, [mediaFilter, t]);

  const serverFilterLabel = useMemo(() => {
    if (serverFilter === ALL_SERVERS_FILTER) return t("servers.all_servers");
    return (
      servers.find((server) => server.key === serverFilter)?.serverName ??
      t("servers.all_servers")
    );
  }, [serverFilter, servers, t]);

  const openMediaFilterModal = useCallback(() => {
    const options: TVOptionItem<FavoritesMediaFilter>[] = [
      {
        label: t("library.filters.all"),
        value: "all",
        selected: mediaFilter === "all",
      },
      {
        label: t("search.movies"),
        value: "movie",
        selected: mediaFilter === "movie",
      },
      {
        label: t("home.hero.tv_shows"),
        value: "tv",
        selected: mediaFilter === "tv",
      },
    ];
    showOptions({
      title: t("library.filters.title"),
      options,
      onSelect: (value) => setMediaFilter(value),
    });
  }, [mediaFilter, showOptions, t]);

  const openServerFilterModal = useCallback(() => {
    const options: TVOptionItem<string>[] = [
      {
        label: t("servers.all_servers"),
        value: ALL_SERVERS_FILTER,
        selected: serverFilter === ALL_SERVERS_FILTER,
      },
      ...servers.map((server) => ({
        label: server.serverName,
        value: server.key,
        selected: serverFilter === server.key,
      })),
    ];
    showOptions({
      title: t("servers.filter_by_server"),
      options,
      onSelect: (value) => setServerFilter(value),
    });
  }, [serverFilter, servers, showOptions, t]);

  const isContinue = activeSegment === "continue";
  const cardOrientation = isContinue ? "horizontal" : "vertical";
  const cardWidth = isContinue ? sizes.posters.landscape : sizes.posters.poster;
  const horizontalPadding = insets.left + HORIZONTAL_PADDING;
  const showServerBadge =
    hasMultipleServers && serverFilter === ALL_SERVERS_FILTER;

  const { columns } = useMemo(
    () =>
      getTVGridLayout(
        windowWidth - 2 * horizontalPadding,
        cardWidth,
        GRID_GAP,
        isContinue ? 2 : 3,
        isContinue ? 4 : 7,
      ),
    [cardWidth, horizontalPadding, isContinue, windowWidth],
  );

  const rows = useMemo(() => {
    const packed: { items: FederatedItem[]; isShortFinalRow: boolean }[] = [];
    for (let index = 0; index < activeEntries.length; index += columns) {
      const slice = activeEntries.slice(index, index + columns);
      packed.push({
        items: slice,
        isShortFinalRow:
          index + columns >= activeEntries.length && slice.length < columns,
      });
    }
    return packed;
  }, [activeEntries, columns]);

  const handlePressEntry = useCallback(
    (entry: FederatedItem) => {
      void openServerItem(entry.item, entry.server, "(watching)");
    },
    [openServerItem],
  );

  const header = (
    <View style={{ paddingBottom: scaleSize(28), gap: scaleSize(20) }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: scaleSize(20),
        }}
      >
        <Text
          testID='tv-watching-header-title'
          style={{
            fontSize: typography.title,
            fontWeight: "700",
            color: HillsTheme.textPrimary,
          }}
        >
          {t("watching.header_title")}
        </Text>
        <TVFocusGuideView
          autoFocus
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: scaleSize(12),
          }}
        >
          <TVButton
            variant='glass'
            onPress={() => router.push("/(auth)/search")}
          >
            <Ionicons
              name='search'
              size={scaleSize(22)}
              color='#FFFFFF'
              style={{ marginRight: scaleSize(8) }}
            />
            <Text
              style={{
                fontSize: typography.callout,
                fontWeight: "600",
                color: "#FFFFFF",
              }}
            >
              {t("tabs.search")}
            </Text>
          </TVButton>
          <TVButton variant='glass' onPress={openMediaFilterModal}>
            <Ionicons
              name='options-outline'
              size={scaleSize(22)}
              color='#FFFFFF'
              style={{ marginRight: scaleSize(8) }}
            />
            <Text
              style={{
                fontSize: typography.callout,
                fontWeight: "600",
                color: "#FFFFFF",
              }}
            >
              {mediaFilterLabel}
            </Text>
          </TVButton>
          {hasMultipleServers && (
            <TVButton variant='glass' onPress={openServerFilterModal}>
              <Ionicons
                name='server-outline'
                size={scaleSize(22)}
                color='#FFFFFF'
                style={{ marginRight: scaleSize(8) }}
              />
              <Text
                numberOfLines={1}
                style={{
                  fontSize: typography.callout,
                  fontWeight: "600",
                  color: "#FFFFFF",
                  maxWidth: scaleSize(220),
                }}
              >
                {serverFilterLabel}
              </Text>
            </TVButton>
          )}
        </TVFocusGuideView>
      </View>

      <TVFocusGuideView
        autoFocus
        style={{
          alignSelf: "flex-start",
          flexDirection: "row",
          alignItems: "center",
          gap: scaleSize(8),
          padding: scaleSize(6),
          borderRadius: scaleSize(999),
          backgroundColor: HillsTheme.surface,
          borderWidth: 1,
          borderColor: HillsTheme.border,
        }}
      >
        <TVTabButton
          label={t("home.continue_watching")}
          active={activeSegment === "continue"}
          switchOnFocus
          onSelect={() => setActiveSegment("continue")}
        />
        <TVTabButton
          label={t("tabs.favorites")}
          active={activeSegment === "favorites"}
          switchOnFocus
          onSelect={() => setActiveSegment("favorites")}
        />
      </TVFocusGuideView>
    </View>
  );

  const renderEntry = useCallback(
    (entry: FederatedItem) => (
      <TVPosterCard
        key={`${entry.server.key}:${entry.item.Id}`}
        item={entry.item}
        orientation={cardOrientation}
        width={cardWidth}
        displayShowName
        showProgress={isContinue}
        preferEpisodeImage={isContinue}
        imageUrlGetter={(item) =>
          (cardOrientation === "horizontal"
            ? resolveItemImageUrl(entry.server.api, item, "wide", {
                width: cardWidth,
                height: (cardWidth * 9) / 16,
                preferEpisodeImage: isContinue,
              })
            : resolveItemImageUrl(entry.server.api, item, "poster", {
                width: cardWidth,
              })
          )?.url
        }
        overlay={
          showServerBadge ? (
            <View
              style={{
                position: "absolute",
                top: scaleSize(10),
                left: scaleSize(10),
                backgroundColor: "rgba(16, 17, 20, 0.82)",
                borderRadius: scaleSize(8),
                paddingHorizontal: scaleSize(10),
                paddingVertical: scaleSize(4),
                borderWidth: 1,
                borderColor: HillsTheme.border,
                maxWidth: cardWidth - scaleSize(20),
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  fontSize: typography.callout,
                  color: HillsTheme.textPrimary,
                  fontWeight: "600",
                }}
              >
                {entry.server.serverName}
              </Text>
            </View>
          ) : undefined
        }
        onPress={() => handlePressEntry(entry)}
        onLongPress={() => showItemActions(entry.item)}
      />
    ),
    [
      cardOrientation,
      cardWidth,
      handlePressEntry,
      isContinue,
      showItemActions,
      showServerBadge,
      typography.callout,
    ],
  );

  return (
    <TVFocusGuideView
      trapFocusLeft
      trapFocusRight
      style={{ flex: 1, width: "100%", backgroundColor: HillsTheme.background }}
    >
      <FlatList
        ref={listRef}
        data={rows}
        key={`${activeSegment}|${cardWidth}`}
        keyExtractor={(row) =>
          `${row.items[0].server.key}:${row.items[0].item.Id}`
        }
        renderItem={({ item: row }) => (
          <TVFocusGuideView
            autoFocus={
              Platform.OS === "ios" &&
              (rows.length === 1 || row.isShortFinalRow)
            }
            style={{
              width: "100%",
              flexDirection: "row",
              justifyContent: "flex-start",
              gap: GRID_GAP,
              overflow: "visible",
            }}
          >
            {row.items.map(renderEntry)}
          </TVFocusGuideView>
        )}
        ItemSeparatorComponent={RowSeparator}
        ListHeaderComponent={header}
        ListEmptyComponent={
          isLoading ? (
            <View
              style={{
                paddingTop: scaleSize(120),
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Loader />
            </View>
          ) : (
            <View
              style={{
                marginTop: scaleSize(48),
                alignSelf: "center",
                alignItems: "center",
                backgroundColor: HillsTheme.surface,
                borderWidth: 1,
                borderColor: HillsTheme.border,
                borderRadius: scaleSize(20),
                paddingHorizontal: scaleSize(48),
                paddingVertical: scaleSize(40),
                maxWidth: scaleSize(680),
                gap: scaleSize(12),
              }}
            >
              <Ionicons
                name={isContinue ? "play-circle-outline" : "heart-outline"}
                size={scaleSize(52)}
                color={HillsTheme.textSecondary}
              />
              <Text
                style={{
                  fontSize: typography.heading,
                  fontWeight: "600",
                  color: HillsTheme.textPrimary,
                  textAlign: "center",
                }}
              >
                {isContinue
                  ? t("watching.empty_continue_title")
                  : t("favorites.noDataTitle")}
              </Text>
              <Text
                style={{
                  fontSize: typography.body,
                  color: HillsTheme.textSecondary,
                  textAlign: "center",
                }}
              >
                {isContinue
                  ? t("watching.empty_continue_subtitle")
                  : t("favorites.noData")}
              </Text>
            </View>
          )
        }
        removeClippedSubviews={false}
        style={{ height: windowHeight }}
        contentInsetAdjustmentBehavior='never'
        contentContainerStyle={{
          paddingTop: getTVContentTop(insets.top, scaleSize(80)),
          paddingBottom: insets.bottom + scaleSize(80),
          paddingHorizontal: horizontalPadding,
        }}
      />
    </TVFocusGuideView>
  );
};

const RowSeparator = () => <View style={{ height: GRID_GAP }} />;
