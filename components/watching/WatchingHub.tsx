import { Ionicons } from "@expo/vector-icons";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { getLibraryApi, getShowApi } from "@jellyfin/sdk/lib/utils/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useAtom } from "jotai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Animated,
  type FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import PagerView, {
  type PagerViewOnPageScrollEvent,
  type PagerViewOnPageSelectedEvent,
  type PagerViewRef,
} from "react-native-pager-view";
import type { CardData } from "@/components/cards/CardData";
import type { FavoritesMediaFilter } from "@/components/home/Favorites";
import {
  type OptionGroup,
  PlatformDropdown,
} from "@/components/PlatformDropdown";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/constants/BottomNav";
import { HillsTheme } from "@/constants/Colors";
import useRouter from "@/hooks/useAppRouter";
import { useInvalidatePlaybackProgressCache } from "@/hooks/useRevalidatePlaybackProgressCache";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { eventBus } from "@/utils/eventBus";
import { WatchingMediaList } from "./WatchingMediaList";
import {
  WATCHING_CAPSULE_HEIGHT,
  WATCHING_CAPSULE_TOP_GAP,
  WatchingSegmentCapsule,
  type WatchingSegmentKey,
  type WatchingSegmentOption,
} from "./WatchingSegmentCapsule";

const WATCHING_LIST_LIMIT = 40;
const WATCHING_FAVORITES_LIMIT = 100;
const WATCHING_HEADER_HEIGHT = 48;
const CONTENT_GAP_BELOW_CAPSULE = 12;
const SEGMENT_ORDER: readonly WatchingSegmentKey[] = ["continue", "favorites"];

const sortByRecentActivity = (items: BaseItemDto[]): BaseItemDto[] =>
  [...items].sort((left, right) => {
    const leftDate = left.UserData?.LastPlayedDate || left.DateCreated || "";
    const rightDate = right.UserData?.LastPlayedDate || right.DateCreated || "";
    return new Date(rightDate).getTime() - new Date(leftDate).getTime();
  });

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

export const WatchingHub: React.FC = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [api] = useAtom(apiAtom);
  const [user] = useAtom(userAtom);
  const queryClient = useQueryClient();
  const invalidateCache = useInvalidatePlaybackProgressCache();

  const [activeSegment, setActiveSegment] =
    useState<WatchingSegmentKey>("continue");
  const [mediaFilter, setMediaFilter] = useState<FavoritesMediaFilter>("all");
  const [refreshing, setRefreshing] = useState(false);

  const pagerRef = useRef<PagerViewRef>(null);
  const continueListRef = useRef<FlatList<CardData>>(null);
  const favoritesListRef = useRef<FlatList<CardData>>(null);
  const scrollProgress = useRef(new Animated.Value(0)).current;

  const hasSession = Boolean(api && user?.Id);

  const segments = useMemo<WatchingSegmentOption[]>(
    () => [
      { key: "continue", label: t("home.continue_watching") },
      { key: "favorites", label: t("tabs.favorites") },
    ],
    [t],
  );

  const filterGroups = useMemo<OptionGroup[]>(
    () => [
      {
        options: [
          {
            type: "radio",
            label: t("library.filters.all"),
            value: "all",
            selected: mediaFilter === "all",
            onPress: () => setMediaFilter("all"),
          },
          {
            type: "radio",
            label: t("search.movies"),
            value: "movie",
            selected: mediaFilter === "movie",
            onPress: () => setMediaFilter("movie"),
          },
          {
            type: "radio",
            label: t("home.hero.tv_shows"),
            value: "tv",
            selected: mediaFilter === "tv",
            onPress: () => setMediaFilter("tv"),
          },
        ],
      },
    ],
    [mediaFilter, t],
  );

  const continueQuery = useQuery({
    queryKey: ["watching", "continue", api?.basePath, user?.Id],
    queryFn: async () => {
      if (!api || !user?.Id) return [];
      const [resumeResponse, nextUpResponse] = await Promise.all([
        getLibraryApi(api).getResumeItems({
          userId: user.Id,
          enableImageTypes: ["Primary", "Backdrop", "Thumb"],
          includeItemTypes: ["Movie", "Episode"],
          startIndex: 0,
          limit: WATCHING_LIST_LIMIT,
        }),
        getShowApi(api).getNextUp({
          userId: user.Id,
          fields: ["MediaSourceCount"],
          limit: WATCHING_LIST_LIMIT,
          startIndex: 0,
          enableImageTypes: ["Primary", "Backdrop", "Thumb"],
          enableResumable: false,
        }),
      ]);
      const combined = [
        ...(resumeResponse.data.Items ?? []),
        ...(nextUpResponse.data.Items ?? []),
      ];
      return deduplicateById(sortByRecentActivity(combined));
    },
    enabled: hasSession,
    staleTime: 60 * 1000,
  });

  const filteredContinueItems = useMemo(
    () =>
      (continueQuery.data ?? []).filter((item) =>
        matchesMediaFilter(item, mediaFilter),
      ),
    [continueQuery.data, mediaFilter],
  );

  const favoritesQuery = useQuery({
    queryKey: ["watching", "favorites", api?.basePath, user?.Id],
    queryFn: async () => {
      if (!api || !user?.Id) return [];
      const response = await getLibraryApi(api).getItems({
        userId: user.Id,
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
    },
    enabled: hasSession,
    staleTime: 60 * 1000,
  });

  const filteredFavoriteItems = useMemo(
    () =>
      (favoritesQuery.data ?? []).filter((item) =>
        matchesMediaFilter(item, mediaFilter),
      ),
    [favoritesQuery.data, mediaFilter],
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        invalidateCache(),
        queryClient.invalidateQueries({ queryKey: ["watching"] }),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [invalidateCache, queryClient]);

  const handleSelectSegment = useCallback(
    (key: WatchingSegmentKey) => {
      const targetIndex = SEGMENT_ORDER.indexOf(key);
      if (targetIndex < 0) return;
      setActiveSegment(key);
      if (pagerRef.current?.setPage) {
        pagerRef.current.setPage(targetIndex);
      } else {
        scrollProgress.setValue(targetIndex);
      }
    },
    [scrollProgress],
  );

  const handlePageScroll = useCallback(
    (event: PagerViewOnPageScrollEvent) => {
      const { position, offset } = event.nativeEvent;
      scrollProgress.setValue(position + offset);
    },
    [scrollProgress],
  );

  const handlePageSelected = useCallback(
    (event: PagerViewOnPageSelectedEvent) => {
      const nextIndex = event.nativeEvent.position;
      const nextKey = SEGMENT_ORDER[nextIndex];
      if (!nextKey) return;
      scrollProgress.setValue(nextIndex);
      setActiveSegment((previous) => {
        if (previous !== nextKey) {
          void Haptics.selectionAsync().catch(() => {});
        }
        return nextKey;
      });
    },
    [scrollProgress],
  );

  useEffect(() => {
    const unsubscribe = eventBus.on("scrollToTop", () => {
      if (activeSegment === "continue") {
        continueListRef.current?.scrollToOffset({ offset: 0, animated: true });
      } else if (activeSegment === "favorites") {
        favoritesListRef.current?.scrollToOffset({ offset: 0, animated: true });
      }
    });
    return () => {
      unsubscribe();
    };
  }, [activeSegment]);

  const headerBottomOffset = insets.top + WATCHING_HEADER_HEIGHT;
  const contentPaddingTop =
    headerBottomOffset +
    WATCHING_CAPSULE_TOP_GAP +
    WATCHING_CAPSULE_HEIGHT +
    CONTENT_GAP_BELOW_CAPSULE;
  const contentPaddingBottom = insets.bottom + FLOATING_TAB_BAR_CLEARANCE;
  const horizontalInset = Math.max(insets.left, insets.right);

  return (
    <View style={styles.root}>
      <View style={styles.contentHost}>
        <PagerView
          ref={pagerRef}
          testID='watching-pager'
          style={styles.pager}
          initialPage={0}
          offscreenPageLimit={1}
          onPageScroll={handlePageScroll}
          onPageSelected={handlePageSelected}
        >
          <View key='continue' style={styles.page} collapsable={false}>
            <WatchingMediaList
              testID='watching-continue-list'
              listRef={continueListRef}
              items={filteredContinueItems}
              isLoading={continueQuery.isLoading}
              refreshing={refreshing}
              onRefresh={handleRefresh}
              emptyIcon='play-circle-outline'
              emptyTitle={t("watching.empty_continue_title")}
              emptySubtitle={t("watching.empty_continue_subtitle")}
              paddingTop={contentPaddingTop}
              paddingBottom={contentPaddingBottom}
              paddingLeft={insets.left}
              paddingRight={insets.right}
            />
          </View>
          <View key='favorites' style={styles.page} collapsable={false}>
            <WatchingMediaList
              testID='watching-favorites-list'
              listRef={favoritesListRef}
              items={filteredFavoriteItems}
              isLoading={favoritesQuery.isLoading}
              refreshing={refreshing}
              onRefresh={handleRefresh}
              emptyIcon='heart-outline'
              emptyTitle={t("favorites.noDataTitle")}
              emptySubtitle={t("favorites.noData")}
              paddingTop={contentPaddingTop}
              paddingBottom={contentPaddingBottom}
              paddingLeft={insets.left}
              paddingRight={insets.right}
            />
          </View>
        </PagerView>
      </View>

      <LinearGradient
        pointerEvents='none'
        colors={[
          HillsTheme.background,
          "rgba(16, 17, 20, 0.86)",
          "rgba(16, 17, 20, 0)",
        ]}
        locations={[0, 0.62, 1]}
        style={[styles.topScrim, { height: contentPaddingTop + 12 }]}
      />

      <View
        pointerEvents='box-none'
        style={[
          styles.topHeader,
          {
            top: insets.top,
            paddingLeft: insets.left + 18,
            paddingRight: insets.right + 14,
          },
        ]}
      >
        <Text
          testID='watching-header-title'
          numberOfLines={1}
          style={styles.headerTitle}
        >
          {t("watching.header_title")}
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            testID='watching-header-search'
            accessibilityRole='button'
            accessibilityLabel={t("tabs.search")}
            hitSlop={8}
            onPress={() => router.push("/(auth)/(tabs)/(watching)/search")}
            style={({ pressed }) => [
              styles.headerIconButton,
              pressed && styles.headerIconButtonPressed,
            ]}
          >
            <Ionicons name='search' size={21} color='#FFFFFF' />
          </Pressable>
          <PlatformDropdown
            title={t("library.filters.title")}
            groups={filterGroups}
            trigger={
              <View
                testID='watching-header-filter'
                accessibilityRole='button'
                accessibilityLabel={t("library.filters.title")}
                style={styles.headerIconButton}
              >
                <Ionicons name='options-outline' size={21} color='#FFFFFF' />
                {mediaFilter !== "all" ? (
                  <View
                    testID='watching-filter-active-dot'
                    style={styles.filterActiveDot}
                  />
                ) : null}
              </View>
            }
          />
        </View>
      </View>

      <WatchingSegmentCapsule
        segments={segments}
        activeKey={activeSegment}
        onSelect={handleSelectSegment}
        scrollProgress={scrollProgress}
        topInset={headerBottomOffset}
        horizontalInset={horizontalInset}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: HillsTheme.background,
  },
  contentHost: {
    flex: 1,
  },
  pager: {
    flex: 1,
  },
  page: {
    flex: 1,
  },
  topScrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  topHeader: {
    position: "absolute",
    left: 0,
    right: 0,
    height: WATCHING_HEADER_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 45,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: HillsTheme.textPrimary,
    letterSpacing: -0.2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerIconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  headerIconButtonPressed: {
    opacity: 0.65,
  },
  filterActiveDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: HillsTheme.accent,
  },
});
