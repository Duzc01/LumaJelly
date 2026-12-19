import { Ionicons } from "@expo/vector-icons";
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
import { useAtom } from "jotai";
import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Animated,
  Easing,
  FlatList,
  Pressable,
  TVFocusGuideView,
  useWindowDimensions,
  View,
} from "react-native";
import { Image } from "@/components/common/ServerImage";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import { HillsTheme } from "@/constants/Colors";
import { getTVContentTop, getTVGridLayout } from "@/constants/TVSizes";
import { useScaledTVTypography } from "@/constants/TVTypography";
import useRouter from "@/hooks/useAppRouter";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { useSettings } from "@/utils/atoms/settings";
import { getItemImageUrl } from "@/utils/jellyfin/image/getItemImageUrl";
import { logAndCaptureError } from "@/utils/log";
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

interface LibraryWithPreview extends BaseItemDto {
  previewItems?: BaseItemDto[];
  itemCount?: number;
}

const TVLibraryCard: React.FC<{
  library: LibraryWithPreview;
  cardWidth: number;
  onPress: () => void;
}> = ({ library, cardWidth, onPress }) => {
  const [api] = useAtom(apiAtom);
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
    if (library.previewItems?.[0]) {
      return getItemImageUrl(api, library.previewItems[0], "backdrop", box);
    }
    return getItemImageUrl(api, library, "backdrop", box);
  }, [api, library, cardWidth, imageHeight]);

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
            {library.itemCount !== undefined && (
              <Text
                numberOfLines={1}
                style={{
                  fontSize: typography.callout,
                  color: HillsTheme.textSecondary,
                  marginTop: scaleSize(4),
                }}
              >
                {library.itemCount} {itemTypeName}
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
  const [api] = useAtom(apiAtom);
  const [user] = useAtom(userAtom);
  const { settings } = useSettings();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const router = useRouter();
  const { t } = useTranslation();
  const typography = useScaledTVTypography();

  const { data: userViews, isLoading: viewsLoading } = useQuery({
    queryKey: ["user-views", user?.Id],
    queryFn: async () => {
      const response = await getUserViewApi(api!).getUserViews({
        userId: user?.Id,
      });
      return response.data.Items || [];
    },
    staleTime: 60 * 1000,
    enabled: !!api && !!user?.Id,
  });

  const libraries = useMemo(
    () =>
      userViews
        ?.filter((l) => !settings?.hiddenLibraries?.includes(l.Id!))
        .filter((l) => l.CollectionType !== "books")
        .filter((l) => l.CollectionType !== "music") || [],
    [userViews, settings?.hiddenLibraries],
  );

  // Fetch item counts and preview items for each library
  const { data: librariesWithData, isLoading: dataLoading } = useQuery({
    queryKey: ["library-data", libraries.map((l) => l.Id).join(",")],
    queryFn: async () => {
      const results: LibraryWithPreview[] = await Promise.all(
        libraries.map(async (library) => {
          // Channels aren't children of the Live TV view, so getItems counts 0,
          // and the view has no backdrop to preview. A failed count leaves only
          // this row without one: the other rows don't depend on Live TV.
          if (library.CollectionType === "livetv") {
            try {
              const channels = await getLiveTvApi(api!).getLiveTvChannels({
                userId: user?.Id,
                limit: 1,
                addCurrentProgram: false,
              });
              return {
                ...library,
                itemCount: channels.data.TotalRecordCount,
                previewItems: [],
              };
            } catch (error) {
              logAndCaptureError("Failed to count the Live TV channels", error);
              return { ...library, previewItems: [] };
            }
          }

          let itemType: string | undefined;
          if (library.CollectionType === "movies") itemType = "Movie";
          else if (library.CollectionType === "tvshows") itemType = "Series";
          else if (library.CollectionType === "boxsets") itemType = "BoxSet";
          else if (library.CollectionType === "playlists")
            itemType = "Playlist";

          const isPlaylistsLib = library.CollectionType === "playlists";

          // Fetch count
          const countResponse = await getLibraryApi(api!).getItems({
            userId: user?.Id,
            parentId: library.Id,
            recursive: true,
            limit: 0,
            includeItemTypes: itemType ? [itemType as any] : undefined,
            ...(isPlaylistsLib ? { mediaTypes: ["Video"] } : {}),
          });

          // Fetch preview items with backdrops
          const previewResponse = await getLibraryApi(api!).getItems({
            userId: user?.Id,
            parentId: library.Id,
            recursive: true,
            limit: 1,
            sortBy: ["Random"],
            includeItemTypes: itemType ? [itemType as any] : undefined,
            imageTypes: ["Backdrop"],
            ...(isPlaylistsLib ? { mediaTypes: ["Video"] } : {}),
          });

          return {
            ...library,
            itemCount: countResponse.data.TotalRecordCount,
            previewItems: previewResponse.data.Items || [],
          };
        }),
      );
      return results;
    },
    enabled: !!api && !!user?.Id && libraries.length > 0,
    staleTime: 60 * 1000,
  });

  const handleLibraryPress = useCallback(
    (library: BaseItemDto) => {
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
    [router],
  );

  const isLoading = viewsLoading || dataLoading;
  const displayLibraries = librariesWithData || libraries;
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
    const grouped: LibraryWithPreview[][] = [];
    for (let index = 0; index < displayLibraries.length; index += columns) {
      grouped.push(displayLibraries.slice(index, index + columns));
    }
    return grouped;
  }, [displayLibraries, columns]);

  const renderRow = useCallback(
    ({ item: row }: { item: LibraryWithPreview[] }) => (
      <TVFocusGuideView
        style={{
          flexDirection: "row",
          gap: CARD_GAP,
          marginBottom: CARD_GAP,
          overflow: "visible",
        }}
      >
        {row.map((library) => (
          <TVLibraryCard
            key={library.Id || library.Name}
            library={library}
            cardWidth={cardWidth}
            onPress={() => handleLibraryPress(library)}
          />
        ))}
      </TVFocusGuideView>
    ),
    [cardWidth, handleLibraryPress],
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
        keyExtractor={(row) => row.map((item) => item.Id || "").join("-")}
        renderItem={renderRow}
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
