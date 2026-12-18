import { Ionicons } from "@expo/vector-icons";
import type {
  BaseItemDto,
  BaseItemDtoQueryResult,
} from "@jellyfin/sdk/lib/generated-client/models";
import { getFilterApi, getLibraryApi } from "@jellyfin/sdk/lib/utils/api";
import { FlashList } from "@shopify/flash-list";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useAtomValue } from "jotai";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { CardKind } from "@/components/cards/CardData";
import { useCardGrid } from "@/components/cards/useCardGrid";
import { Text } from "@/components/common/Text";
import { getItemNavigation } from "@/components/common/TouchableItemRouter";
import { Loader } from "@/components/Loader";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/constants/BottomNav";
import { HillsTheme } from "@/constants/Colors";
import useRouter from "@/hooks/useAppRouter";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import type { SortByOption, SortOrderOption } from "@/utils/atoms/filters";
import { nextStartIndex } from "@/utils/jellyfin/search";
import { getContinueWatching } from "@/utils/library/continueWatching";
import {
  type FolderEntry,
  fetchFolderPage,
  folderEntries,
  isDirectory,
  isVirtualFolder,
} from "@/utils/library/folderItems";
import {
  getLibraryItemTypes,
  serverSortBy,
} from "@/utils/library/libraryItemsQuery";

const CATEGORY_PAGE_SIZE = 36;
const CONTINUE_WATCHING_LIMIT = 50;

interface CategoryGridProps {
  items: BaseItemDto[];
  columns: number;
  cardKind?: CardKind;
  isLoading: boolean;
  totalCount?: number;
  headerLeft?: React.ReactNode;
  fileNamesOnly?: boolean;
  onEndReached?: () => void;
  onPressItem?: (item: BaseItemDto) => void;
}

const CategoryPosterGrid: React.FC<CategoryGridProps> = ({
  items,
  columns,
  cardKind = "portrait",
  isLoading,
  totalCount,
  headerLeft,
  fileNamesOnly,
  onEndReached,
  onPressItem,
}) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const grid = useCardGrid({
    items,
    columns,
    kind: cardKind,
    enableActionSheet: true,
    onPressItem,
  });

  const cards = useMemo(
    () =>
      fileNamesOnly
        ? grid.data.map((card) => ({
            ...card,
            subtitle: null,
            unplayedCount: 0,
          }))
        : grid.data,
    [fileNamesOnly, grid.data],
  );

  if (isLoading && items.length === 0) {
    return (
      <View style={styles.centered}>
        <Loader />
      </View>
    );
  }

  return (
    <>
      <FlashList
        key={`${cardKind}|${columns}`}
        data={cards}
        renderItem={grid.renderItem}
        extraData={[cardKind, columns]}
        keyExtractor={grid.keyExtractor}
        numColumns={columns}
        onEndReached={onEndReached}
        onEndReachedThreshold={1}
        ListHeaderComponent={
          headerLeft || typeof totalCount === "number" ? (
            <View style={styles.subHeader}>
              <View style={styles.subHeaderLeft}>{headerLeft}</View>
              {typeof totalCount === "number" && (
                <Text style={styles.countText}>
                  {t("library.items_count", { count: totalCount })}
                </Text>
              )}
            </View>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>{t("library.no_results")}</Text>
          </View>
        }
        contentContainerStyle={{
          paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
        ItemSeparatorComponent={() => <View style={{ height: grid.rowGap }} />}
      />
      {grid.actionSheet}
    </>
  );
};

interface SharedTabProps {
  libraryId: string;
  library: BaseItemDto;
  columns: number;
  cardKind?: CardKind;
  active: boolean;
}

/** Continue Watching tab scoped to the current library. */
export const ContinueWatchingTabPage: React.FC<SharedTabProps> = ({
  libraryId,
  columns,
  cardKind = "portrait",
  active,
}) => {
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["resumeItems", "library", libraryId, user?.Id],
    queryFn: async () => {
      if (!api || !user?.Id) return [];
      return getContinueWatching(
        api,
        user.Id,
        CONTINUE_WATCHING_LIMIT,
        libraryId,
      );
    },
    enabled: active && !!api && !!user?.Id && !!libraryId,
  });

  return (
    <CategoryPosterGrid
      items={items}
      columns={columns}
      cardKind={cardKind}
      isLoading={isLoading}
      totalCount={items.length}
    />
  );
};

interface FavoritesTabProps extends SharedTabProps {
  sortBy: SortByOption;
  sortOrder: SortOrderOption;
  serverVersion?: string | null;
}

/** Favorites tab scoped to the current library. */
export const FavoritesTabPage: React.FC<FavoritesTabProps> = ({
  libraryId,
  library,
  columns,
  cardKind = "portrait",
  active,
  sortBy,
  sortOrder,
  serverVersion,
}) => {
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const collectionType = library.CollectionType;

  const { data, isLoading, hasNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: [
      "hills-library-favorites",
      libraryId,
      collectionType,
      sortBy,
      sortOrder,
      serverVersion,
      user?.Id,
    ],
    queryFn: async ({
      pageParam,
    }: {
      pageParam: number;
    }): Promise<BaseItemDtoQueryResult | null> => {
      if (!api || !user?.Id) return null;
      const response = await getLibraryApi(api).getItems({
        userId: user.Id,
        parentId: libraryId,
        filters: ["IsFavorite"],
        recursive: true,
        includeItemTypes: getLibraryItemTypes(collectionType),
        sortBy: [
          serverSortBy(sortBy, collectionType, serverVersion),
          "SortName",
          "ProductionYear",
        ],
        sortOrder: [sortOrder],
        limit: CATEGORY_PAGE_SIZE,
        startIndex: pageParam,
        enableImageTypes: ["Primary", "Backdrop", "Thumb"],
        imageTypeLimit: 1,
        fields: ["PrimaryImageAspectRatio", "SortName"],
      });
      return response.data ?? null;
    },
    getNextPageParam: (_lastPage, pages) => nextStartIndex(pages),
    initialPageParam: 0,
    enabled: active && !!api && !!user?.Id && !!libraryId,
  });

  const items = useMemo(
    () =>
      (data?.pages.flatMap((page) => page?.Items).filter(Boolean) as
        | BaseItemDto[]
        | undefined) ?? [],
    [data],
  );
  const totalCount = data?.pages[0]?.TotalRecordCount ?? items.length;

  return (
    <CategoryPosterGrid
      items={items}
      columns={columns}
      cardKind={cardKind}
      isLoading={isLoading}
      totalCount={totalCount}
      onEndReached={() => {
        if (hasNextPage) fetchNextPage();
      }}
    />
  );
};

interface TaxonomyTabProps extends SharedTabProps {
  kind: "genres" | "tags";
  sortBy: SortByOption;
  sortOrder: SortOrderOption;
  serverVersion?: string | null;
}

/**
 * Genres or Tags tab: shows every genre/tag in the library as tappable cards
 * and drills into that genre/tag's poster grid in place without pushing a route.
 */
export const TaxonomyTabPage: React.FC<TaxonomyTabProps> = ({
  libraryId,
  library,
  columns,
  cardKind = "portrait",
  active,
  kind,
  sortBy,
  sortOrder,
  serverVersion,
}) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const collectionType = library.CollectionType;
  const [selectedValue, setSelectedValue] = useState<string | null>(null);

  const { data: legacyFilters, isLoading: isLoadingTerms } = useQuery({
    queryKey: ["hills-library-legacy-filters", libraryId, user?.Id],
    queryFn: async () => {
      if (!api) return { Genres: [], Years: [], Tags: [] };
      const response = await getFilterApi(api).getQueryFiltersLegacy({
        userId: user?.Id,
        parentId: libraryId,
      });
      return {
        Genres: response.data.Genres ?? [],
        Years: [...(response.data.Years ?? [])]
          .sort((a, b) => b - a)
          .map(String),
        Tags: response.data.Tags ?? [],
      };
    },
    enabled: active && !!api && !!user?.Id && !!libraryId,
    staleTime: 5 * 60 * 1000,
  });

  const terms = useMemo(
    () =>
      (kind === "genres" ? legacyFilters?.Genres : legacyFilters?.Tags) ?? [],
    [kind, legacyFilters?.Genres, legacyFilters?.Tags],
  );

  const drilledQuery = useInfiniteQuery({
    queryKey: [
      "hills-library-taxonomy-items",
      libraryId,
      kind,
      selectedValue,
      sortBy,
      sortOrder,
      serverVersion,
      user?.Id,
    ],
    queryFn: async ({
      pageParam,
    }: {
      pageParam: number;
    }): Promise<BaseItemDtoQueryResult | null> => {
      if (!api || !user?.Id || !selectedValue) return null;
      const response = await getLibraryApi(api).getItems({
        userId: user.Id,
        parentId: libraryId,
        recursive: true,
        includeItemTypes: getLibraryItemTypes(collectionType),
        genres: kind === "genres" ? [selectedValue] : undefined,
        tags: kind === "tags" ? [selectedValue] : undefined,
        sortBy: [
          serverSortBy(sortBy, collectionType, serverVersion),
          "SortName",
          "ProductionYear",
        ],
        sortOrder: [sortOrder],
        limit: CATEGORY_PAGE_SIZE,
        startIndex: pageParam,
        enableImageTypes: ["Primary", "Backdrop", "Thumb"],
        imageTypeLimit: 1,
        fields: ["PrimaryImageAspectRatio", "SortName"],
      });
      return response.data ?? null;
    },
    getNextPageParam: (_lastPage, pages) => nextStartIndex(pages),
    initialPageParam: 0,
    enabled: active && !!selectedValue && !!api && !!user?.Id && !!libraryId,
  });

  const drilledItems = useMemo(
    () =>
      (drilledQuery.data?.pages
        .flatMap((page) => page?.Items)
        .filter(Boolean) as BaseItemDto[] | undefined) ?? [],
    [drilledQuery.data],
  );

  if (selectedValue) {
    const totalCount =
      drilledQuery.data?.pages[0]?.TotalRecordCount ?? drilledItems.length;
    return (
      <CategoryPosterGrid
        items={drilledItems}
        columns={columns}
        cardKind={cardKind}
        isLoading={drilledQuery.isLoading}
        totalCount={totalCount}
        headerLeft={
          <Pressable
            testID={`hills-taxonomy-back-${kind}`}
            onPress={() => setSelectedValue(null)}
            style={styles.breadcrumbPill}
          >
            <Ionicons
              name='chevron-back'
              size={15}
              color={HillsTheme.textPrimary}
            />
            <Text style={styles.breadcrumbText} numberOfLines={1}>
              {selectedValue}
            </Text>
          </Pressable>
        }
        onEndReached={() => {
          if (drilledQuery.hasNextPage) drilledQuery.fetchNextPage();
        }}
      />
    );
  }

  if (isLoadingTerms) {
    return (
      <View style={styles.centered}>
        <Loader />
      </View>
    );
  }

  if (terms.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyText}>{t("library.no_results")}</Text>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.taxonomyList,
        {
          paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE,
        },
      ]}
    >
      <View style={styles.subHeaderNoPad}>
        <View />
        <Text style={styles.countText}>
          {t("library.items_count", { count: terms.length })}
        </Text>
      </View>
      <View style={styles.taxonomyGrid}>
        {terms.map((term) => (
          <Pressable
            key={term}
            testID={`hills-taxonomy-${kind}-${term}`}
            onPress={() => setSelectedValue(term)}
            style={styles.taxonomyCard}
          >
            <Ionicons
              name={kind === "genres" ? "film-outline" : "pricetag-outline"}
              size={16}
              color={HillsTheme.textSecondary}
            />
            <Text style={styles.taxonomyCardText} numberOfLines={1}>
              {term}
            </Text>
            <Ionicons
              name='chevron-forward'
              size={14}
              color={HillsTheme.textMuted}
            />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
};

/** Collections (BoxSets) scoped to the current library. */
export const CollectionsTabPage: React.FC<SharedTabProps> = ({
  libraryId,
  columns,
  cardKind = "portrait",
  active,
}) => {
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);

  const { data, isLoading, hasNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: ["hills-library-collections", libraryId, user?.Id],
    queryFn: async ({
      pageParam,
    }: {
      pageParam: number;
    }): Promise<BaseItemDtoQueryResult | null> => {
      if (!api || !user?.Id) return null;
      const response = await getLibraryApi(api).getItems({
        userId: user.Id,
        parentId: libraryId,
        includeItemTypes: ["BoxSet"],
        recursive: true,
        sortBy: ["SortName"],
        sortOrder: ["Ascending"],
        limit: CATEGORY_PAGE_SIZE,
        startIndex: pageParam,
        enableImageTypes: ["Primary", "Backdrop", "Thumb"],
        imageTypeLimit: 1,
        fields: ["PrimaryImageAspectRatio", "SortName"],
      });
      return response.data ?? null;
    },
    getNextPageParam: (_lastPage, pages) => nextStartIndex(pages),
    initialPageParam: 0,
    enabled: active && !!api && !!user?.Id && !!libraryId,
  });

  const items = useMemo(
    () =>
      (data?.pages.flatMap((page) => page?.Items).filter(Boolean) as
        | BaseItemDto[]
        | undefined) ?? [],
    [data],
  );
  const totalCount = data?.pages[0]?.TotalRecordCount ?? items.length;

  return (
    <CategoryPosterGrid
      items={items}
      columns={columns}
      cardKind={cardKind}
      isLoading={isLoading}
      totalCount={totalCount}
      onEndReached={() => {
        if (hasNextPage) fetchNextPage();
      }}
    />
  );
};

/** Folder hierarchy browser scoped to the current library. */
export const FoldersTabPage: React.FC<SharedTabProps> = ({
  libraryId,
  library,
  columns,
  cardKind = "portrait",
  active,
}) => {
  const { t } = useTranslation();
  const router = useRouter();
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);

  const [folderStack, setFolderStack] = useState<FolderEntry[]>([]);
  const currentFolder = folderStack.at(-1) ?? library;
  const folderId = currentFolder.Id ?? libraryId;
  const virtualChildren = isVirtualFolder(currentFolder)
    ? currentFolder.virtualChildren
    : undefined;

  const { data, isLoading, hasNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: ["library-items", libraryId, "folders", folderId, user?.Id],
    queryFn: async ({ pageParam }) => {
      if (!api || !user?.Id) return null;
      return fetchFolderPage(
        api,
        user.Id,
        { ...currentFolder, Id: folderId },
        pageParam,
        CATEGORY_PAGE_SIZE,
      );
    },
    getNextPageParam: (page) => page?.next,
    initialPageParam: 0,
    enabled: active && !virtualChildren && !!api && !!user?.Id && !!folderId,
  });

  const items = useMemo(
    () =>
      folderEntries(
        virtualChildren ??
          data?.pages.flatMap((page) => page?.entries ?? []) ??
          [],
        currentFolder,
      ),
    [data, currentFolder, virtualChildren],
  );

  const handlePressItem = useCallback(
    (item: FolderEntry) => {
      if (item.Id && isDirectory(item)) {
        setFolderStack((prev) => [...prev, item]);
        return;
      }
      router.push(getItemNavigation(item, "(libraries)") as never);
    },
    [router],
  );

  const canGoUp = folderStack.length > 0;

  return (
    <CategoryPosterGrid
      items={items}
      columns={columns}
      cardKind={cardKind}
      isLoading={!virtualChildren && isLoading}
      key={folderId}
      fileNamesOnly
      totalCount={virtualChildren || !hasNextPage ? items.length : undefined}
      onPressItem={handlePressItem}
      headerLeft={
        canGoUp ? (
          <Pressable
            testID='hills-folder-back-btn'
            onPress={() => setFolderStack((prev) => prev.slice(0, -1))}
            style={styles.breadcrumbPill}
          >
            <Ionicons
              name='chevron-back'
              size={15}
              color={HillsTheme.textPrimary}
            />
            <Text style={styles.breadcrumbText} numberOfLines={1}>
              {currentFolder.Name ?? t("library.folders_root")}
            </Text>
          </Pressable>
        ) : undefined
      }
      onEndReached={() => {
        if (!virtualChildren && hasNextPage) fetchNextPage();
      }}
    />
  );
};

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBox: {
    paddingTop: 72,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 16,
    fontWeight: "600",
    color: HillsTheme.textMuted,
  },
  subHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 10,
  },
  subHeaderNoPad: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
  },
  subHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
  },
  countText: {
    fontSize: 13,
    fontWeight: "500",
    color: HillsTheme.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  breadcrumbPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: HillsTheme.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.border,
    maxWidth: 240,
  },
  breadcrumbText: {
    fontSize: 13,
    fontWeight: "600",
    color: HillsTheme.textPrimary,
  },
  taxonomyList: {
    paddingHorizontal: 14,
    paddingTop: 4,
  },
  taxonomyGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  taxonomyCard: {
    width: "48%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: HillsTheme.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HillsTheme.borderSubtle,
  },
  taxonomyCardText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: HillsTheme.textPrimary,
  },
});
