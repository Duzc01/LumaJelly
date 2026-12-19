import { Ionicons } from "@expo/vector-icons";
import type { Api } from "@jellyfin/sdk";
import type {
  BaseItemDto,
  CollectionType,
} from "@jellyfin/sdk/lib/generated-client/models";
import {
  getLibraryApi,
  getLiveTvApi,
  getUserViewApi,
} from "@jellyfin/sdk/lib/utils/api";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useAtomValue } from "jotai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Animated,
  Easing,
  FlatList,
  Pressable,
  ScrollView,
  TVFocusGuideView,
  useWindowDimensions,
  View,
} from "react-native";
import { Image } from "@/components/common/ServerImage";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import { TVTabButton } from "@/components/tv/TVTabButton";
import { HillsTheme } from "@/constants/Colors";
import { getTVContentTop, getTVGridLayout } from "@/constants/TVSizes";
import { useScaledTVTypography } from "@/constants/TVTypography";
import useRouter from "@/hooks/useAppRouter";
import { useMultiServerSessions } from "@/hooks/useMultiServerSessions";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { userAtom } from "@/providers/JellyfinProvider";
import { useSettings } from "@/utils/atoms/settings";
import { getItemImageUrl } from "@/utils/jellyfin/image/getItemImageUrl";
import { logAndCaptureError } from "@/utils/log";
import {
  ALL_SERVERS_FILTER,
  type FederatedItem,
  fetchAcrossServers,
  filterFederatedItemsByServer,
} from "@/utils/multiServer";
import { scaleSize } from "@/utils/scaleSize";

const HORIZONTAL_PADDING = scaleSize(80);
const TARGET_CARD_WIDTH = scaleSize(400);
const CARD_GAP = scaleSize(28);
const SCALE_PADDING = scaleSize(20);

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const icons: Record<CollectionType, IconName> = {
  movies: "film",
  tvshows: "tv",
  music: "musical-notes",
  books: "book",
  homevideos: "videocam",
  boxsets: "albums",
  playlists: "list",
  folders: "folder",
  livetv: "tv",
  musicvideos: "musical-notes",
  photos: "images",
  trailers: "videocam",
  unknown: "help-circle",
} as const;

interface PersistedLibraryEntry {
  item: FederatedItem["item"];
  serverKey: string;
  compositeId: string;
  server?: { key?: string };
}

interface LibraryMeta {
  previewItems?: BaseItemDto[];
  itemCount?: number;
}

interface LibraryRowEntry extends FederatedItem {
  previewItems?: BaseItemDto[];
  itemCount?: number;
}

const TVLibraryCard: React.FC<{
  library: BaseItemDto;
  api: Api;
  previewItems?: BaseItemDto[];
  itemCount?: number;
  serverLabel?: string;
  cardWidth: number;
  onPress: () => void;
}> = ({
  library,
  api,
  previewItems,
  itemCount,
  serverLabel,
  cardWidth,
  onPress,
}) => {
  const { t } = useTranslation();
  const typography = useScaledTVTypography();
  const [focused, setFocused] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const imageHeight = Math.round((cardWidth * 9) / 16);

  const animateTo = (toScale: number) => {
    Animated.timing(scale, {
      toValue: toScale,
      duration: 160,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  };

  const backdropUrl = useMemo(() => {
    const box = {
      width: cardWidth,
      height: imageHeight,
    };
    const libraryPrimary = getItemImageUrl(api, library, "primary", box);
    if (libraryPrimary) return libraryPrimary;
    if (previewItems?.[0]) {
      return getItemImageUrl(api, previewItems[0], "backdrop", box);
    }
    return getItemImageUrl(api, library, "backdrop", box);
  }, [api, library, previewItems, cardWidth, imageHeight]);

  const iconName = icons[library.CollectionType!] || "folder";

  const itemTypeName = useMemo(() => {
    if (library.CollectionType === "movies")
      return t("library.item_types.movies");
    if (library.CollectionType === "tvshows")
      return t("library.item_types.series");
    if (library.CollectionType === "boxsets")
      return t("library.item_types.boxsets");
    if (library.CollectionType === "playlists")
      return t("library.item_types.playlists");
    if (library.CollectionType === "music")
      return t("library.item_types.items");
    if (library.CollectionType === "livetv") return t("live_tv.tabs.channels");
    return t("library.item_types.items");
  }, [library.CollectionType, t]);

  return (
    <Pressable
      onPress={onPress}
      onFocus={() => {
        setFocused(true);
        animateTo(1.04);
      }}
      onBlur={() => {
        setFocused(false);
        animateTo(1);
      }}
      style={{ width: cardWidth }}
    >
      <Animated.View
        style={{
          transform: [{ scale }],
          width: cardWidth,
          borderRadius: scaleSize(18),
          overflow: "hidden",
          backgroundColor: HillsTheme.surface,
          borderWidth: focused ? scaleSize(3) : 1,
          borderColor: focused ? HillsTheme.accentSolid : HillsTheme.border,
          shadowColor: "#FFFFFF",
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: focused ? 0.45 : 0,
          shadowRadius: focused ? scaleSize(20) : 0,
        }}
      >
        <View
          style={{
            width: "100%",
            height: imageHeight,
            backgroundColor: HillsTheme.surfaceElevated,
            overflow: "hidden",
          }}
        >
          {backdropUrl ? (
            <Image
              source={{ uri: backdropUrl }}
              style={{ width: "100%", height: "100%" }}
              contentFit='cover'
              cachePolicy='memory-disk'
            />
          ) : (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons
                name={iconName}
                size={scaleSize(48)}
                color={HillsTheme.textSecondary}
              />
            </View>
          )}
          <LinearGradient
            colors={["transparent", "rgba(16,17,20,0.68)"]}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: "45%",
            }}
          />
          <View
            style={{
              position: "absolute",
              top: scaleSize(14),
              left: scaleSize(14),
              width: scaleSize(44),
              height: scaleSize(44),
              borderRadius: scaleSize(12),
              backgroundColor: HillsTheme.badgeBg,
              borderWidth: 1,
              borderColor: HillsTheme.border,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Ionicons
              name={iconName}
              size={scaleSize(22)}
              color={HillsTheme.textPrimary}
            />
          </View>
          {serverLabel ? (
            <View
              style={{
                position: "absolute",
                top: scaleSize(14),
                right: scaleSize(14),
                maxWidth: "58%",
                paddingHorizontal: scaleSize(14),
                paddingVertical: scaleSize(6),
                borderRadius: scaleSize(999),
                backgroundColor: HillsTheme.badgeBg,
                borderWidth: 1,
                borderColor: HillsTheme.border,
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  fontSize: typography.callout,
                  fontWeight: "600",
                  color: HillsTheme.textPrimary,
                }}
              >
                {serverLabel}
              </Text>
            </View>
          ) : null}
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: scaleSize(20),
            paddingVertical: scaleSize(16),
            gap: scaleSize(12),
          }}
        >
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              style={{
                fontSize: typography.title,
                fontWeight: "700",
                color: HillsTheme.textPrimary,
              }}
            >
              {library.Name}
            </Text>
            {itemCount !== undefined && (
              <Text
                numberOfLines={1}
                style={{
                  fontSize: typography.callout,
                  color: HillsTheme.textSecondary,
                  marginTop: scaleSize(4),
                }}
              >
                {itemCount} {itemTypeName}
              </Text>
            )}
          </View>
          <Ionicons
            name='chevron-forward'
            size={scaleSize(22)}
            color={focused ? HillsTheme.textPrimary : HillsTheme.textMuted}
          />
        </View>
      </Animated.View>
    </Pressable>
  );
};

export const TVLibraries: React.FC = () => {
  const user = useAtomValue(userAtom);
  const { settings } = useSettings();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const router = useRouter();
  const { t } = useTranslation();
  const typography = useScaledTVTypography();
  const { servers, hasMultipleServers, openServerItem } =
    useMultiServerSessions();
  const [serverFilter, setServerFilter] = useState<string>(ALL_SERVERS_FILTER);

  const serverKeysSignature = useMemo(
    () => servers.map((server) => server.key).join("|"),
    [servers],
  );

  const activeServerByKey = useMemo(
    () => new Map(servers.map((server) => [server.key, server])),
    [servers],
  );

  useEffect(() => {
    if (
      serverFilter !== ALL_SERVERS_FILTER &&
      !servers.some((server) => server.key === serverFilter)
    ) {
      setServerFilter(ALL_SERVERS_FILTER);
    }
  }, [servers, serverFilter]);

  const { data: persistedViews, isLoading: viewsLoading } = useQuery({
    queryKey: ["user-views", user?.Id, serverKeysSignature],
    queryFn: async (): Promise<PersistedLibraryEntry[]> => {
      if (servers.length === 0) return [];
      const federated = await fetchAcrossServers(servers, async (server) => {
        const response = await getUserViewApi(server.api).getUserViews({
          userId: server.userId,
        });
        return response.data.Items ?? [];
      });
      return federated.map(({ item, server, compositeId }) => ({
        item,
        serverKey: server.key,
        compositeId,
      }));
    },
    staleTime: 60 * 1000,
    enabled: servers.length > 0,
  });

  const hydratedLibraries = useMemo<FederatedItem[]>(() => {
    const resolved: FederatedItem[] = [];
    for (const entry of persistedViews ?? []) {
      const serverKey = entry.serverKey ?? entry.server?.key;
      if (!serverKey) continue;
      const liveServer = activeServerByKey.get(serverKey);
      if (!liveServer) continue;
      resolved.push({
        item: entry.item,
        server: liveServer,
        compositeId: entry.compositeId,
      });
    }
    return resolved
      .filter(
        (entry) =>
          !entry.server.isCurrent ||
          !settings?.hiddenLibraries?.includes(entry.item.Id!),
      )
      .filter((entry) => entry.item.CollectionType !== "books")
      .filter((entry) => entry.item.CollectionType !== "music");
  }, [activeServerByKey, persistedViews, settings?.hiddenLibraries]);

  const libraries = useMemo(
    () => filterFederatedItemsByServer(hydratedLibraries, serverFilter),
    [hydratedLibraries, serverFilter],
  );

  const libraryMetaKey = useMemo(
    () => hydratedLibraries.map((entry) => entry.compositeId).join(","),
    [hydratedLibraries],
  );

  const { data: libraryMetaById, isLoading: dataLoading } = useQuery({
    queryKey: ["tv-library-data", user?.Id, libraryMetaKey],
    queryFn: async (): Promise<Record<string, LibraryMeta>> => {
      const entries = await Promise.all(
        hydratedLibraries.map(async (entry): Promise<[string, LibraryMeta]> => {
          const { item: library, server, compositeId } = entry;
          if (library.CollectionType === "livetv") {
            try {
              const channels = await getLiveTvApi(server.api).getLiveTvChannels(
                {
                  userId: server.userId,
                  limit: 1,
                  addCurrentProgram: false,
                },
              );
              return [
                compositeId,
                {
                  itemCount: channels.data.TotalRecordCount,
                  previewItems: [],
                },
              ];
            } catch (error) {
              logAndCaptureError("Failed to count the Live TV channels", error);
              return [compositeId, { previewItems: [] }];
            }
          }

          let itemType: string | undefined;
          if (library.CollectionType === "movies") itemType = "Movie";
          else if (library.CollectionType === "tvshows") itemType = "Series";
          else if (library.CollectionType === "boxsets") itemType = "BoxSet";
          else if (library.CollectionType === "playlists")
            itemType = "Playlist";

          const isPlaylistsLib = library.CollectionType === "playlists";

          try {
            const [countResponse, previewResponse] = await Promise.all([
              getLibraryApi(server.api).getItems({
                userId: server.userId,
                parentId: library.Id,
                recursive: true,
                limit: 0,
                includeItemTypes: itemType ? [itemType as any] : undefined,
                ...(isPlaylistsLib ? { mediaTypes: ["Video"] } : {}),
              }),
              getLibraryApi(server.api).getItems({
                userId: server.userId,
                parentId: library.Id,
                recursive: true,
                limit: 1,
                sortBy: ["Random"],
                includeItemTypes: itemType ? [itemType as any] : undefined,
                imageTypes: ["Backdrop"],
                ...(isPlaylistsLib ? { mediaTypes: ["Video"] } : {}),
              }),
            ]);

            return [
              compositeId,
              {
                itemCount: countResponse.data.TotalRecordCount,
                previewItems: previewResponse.data.Items || [],
              },
            ];
          } catch (error) {
            logAndCaptureError("Failed to fetch TV library metadata", error);
            return [compositeId, { previewItems: [] }];
          }
        }),
      );
      return Object.fromEntries(entries);
    },
    enabled: hydratedLibraries.length > 0,
    staleTime: 60 * 1000,
  });

  const handleLibraryPress = useCallback(
    (entry: FederatedItem) => {
      if (!entry.server.isCurrent) {
        void openServerItem(entry.item, entry.server, "(libraries)");
        return;
      }
      const library = entry.item;
      if (library.CollectionType === "livetv") {
        router.push("/(auth)/livetv/programs");
        return;
      }
      if (library.CollectionType === "music") {
        router.push({
          pathname: "/(auth)/music/[libraryId]/suggestions",
          params: { libraryId: library.Id! },
        });
      } else {
        router.push({
          pathname: "/(auth)/[libraryId]",
          params: { libraryId: library.Id! },
        });
      }
    },
    [openServerItem, router],
  );

  const isLoading = viewsLoading || dataLoading;
  const showServerLabels =
    hasMultipleServers && serverFilter === ALL_SERVERS_FILTER;
  const displayLibraries = useMemo<LibraryRowEntry[]>(
    () =>
      libraries.map((entry) => {
        const meta = libraryMetaById?.[entry.compositeId];
        return {
          ...entry,
          itemCount: meta?.itemCount,
          previewItems: meta?.previewItems,
        };
      }),
    [libraries, libraryMetaById],
  );
  const horizontalPadding = insets.left + HORIZONTAL_PADDING;
  const { columns, cardWidth } = useMemo(
    () =>
      getTVGridLayout(
        windowWidth - horizontalPadding * 2,
        TARGET_CARD_WIDTH,
        CARD_GAP,
        2,
        4,
      ),
    [windowWidth, horizontalPadding],
  );
  const rows = useMemo(() => {
    const grouped: LibraryRowEntry[][] = [];
    for (let index = 0; index < displayLibraries.length; index += columns) {
      grouped.push(displayLibraries.slice(index, index + columns));
    }
    return grouped;
  }, [displayLibraries, columns]);

  const renderRow = useCallback(
    ({ item: row }: { item: LibraryRowEntry[] }) => (
      <TVFocusGuideView
        style={{
          flexDirection: "row",
          gap: CARD_GAP,
          marginBottom: CARD_GAP,
          overflow: "visible",
        }}
      >
        {row.map((entry) => (
          <TVLibraryCard
            key={entry.compositeId}
            library={entry.item}
            api={entry.server.api}
            previewItems={entry.previewItems}
            itemCount={entry.itemCount}
            serverLabel={showServerLabels ? entry.server.serverName : undefined}
            cardWidth={cardWidth}
            onPress={() => handleLibraryPress(entry)}
          />
        ))}
      </TVFocusGuideView>
    ),
    [cardWidth, handleLibraryPress, showServerLabels],
  );

  if (isLoading && libraries.length === 0) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: HillsTheme.background,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Loader />
      </View>
    );
  }

  if (!displayLibraries || displayLibraries.length === 0) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: HillsTheme.background,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Text
          style={{ fontSize: typography.body, color: HillsTheme.textSecondary }}
        >
          {t("library.no_libraries_found")}
        </Text>
      </View>
    );
  }

  const serverFilterHeader = hasMultipleServers ? (
    <View style={{ marginBottom: scaleSize(24), width: "100%" }}>
      <TVFocusGuideView autoFocus style={{ width: "100%" }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ overflow: "visible" }}
          contentContainerStyle={{
            flexDirection: "row",
            alignItems: "center",
            gap: scaleSize(10),
            paddingVertical: scaleSize(8),
            paddingHorizontal: scaleSize(4),
          }}
        >
          <TVTabButton
            testID='tv-library-server-filter-all'
            label={t("servers.all_servers")}
            active={serverFilter === ALL_SERVERS_FILTER}
            onSelect={() => setServerFilter(ALL_SERVERS_FILTER)}
          />
          {servers.map((server) => (
            <TVTabButton
              key={server.key}
              testID={`tv-library-server-filter-${server.key}`}
              label={server.serverName}
              active={serverFilter === server.key}
              onSelect={() => setServerFilter(server.key)}
            />
          ))}
        </ScrollView>
      </TVFocusGuideView>
    </View>
  ) : undefined;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: HillsTheme.background,
        paddingTop: getTVContentTop(insets.top, scaleSize(80)),
        paddingBottom: insets.bottom + scaleSize(40),
      }}
    >
      <FlatList
        data={rows}
        keyExtractor={(row) => row.map((item) => item.compositeId).join("-")}
        renderItem={renderRow}
        ListHeaderComponent={serverFilterHeader}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={false}
        style={{ overflow: "visible" }}
        contentContainerStyle={{
          paddingBottom: scaleSize(40),
          paddingHorizontal: horizontalPadding,
          paddingVertical: SCALE_PADDING,
        }}
      />
    </View>
  );
};
