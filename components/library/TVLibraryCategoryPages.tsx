import { Ionicons } from "@expo/vector-icons";
import type {
  BaseItemDto,
  BaseItemDtoQueryResult,
} from "@jellyfin/sdk/lib/generated-client/models";
import { getFilterApi, getLibraryApi } from "@jellyfin/sdk/lib/utils/api";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useAtomValue } from "jotai";
import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, View } from "react-native";
import { Text } from "@/components/common/Text";
import { TVButton } from "@/components/tv/TVButton";
import { HillsTheme } from "@/constants/Colors";
import { useScaledTVTypography } from "@/constants/TVTypography";
import type { TVGridPagination } from "@/hooks/useTVGridPaging";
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
import type { HillsLibraryTab } from "@/utils/library/hillsLibraryTabs";
import {
  getLibraryItemTypes,
  serverSortBy,
} from "@/utils/library/libraryItemsQuery";
import { scaleSize } from "@/utils/scaleSize";

const CATEGORY_PAGE_SIZE = 36;
const CONTINUE_WATCHING_LIMIT = 50;

interface UseTVLibraryCategoryDataParams {
  libraryId: string;
  library: BaseItemDto | null | undefined;
  activeTab: HillsLibraryTab;
  sortBy: SortByOption;
  sortOrder: SortOrderOption;
  serverVersion?: string | null;
}

export interface TVCategoryTabData {
  mode: "items" | "terms";
  items: BaseItemDto[];
  terms: string[];
  orientation: "vertical" | "horizontal";
  fileNamesOnly: boolean;
  isLoading: boolean;
  pagination: TVGridPagination;
  resultKey: string;
  totalCount?: number;
  breadcrumbLabel?: string;
  breadcrumbTestID?: string;
  onBreadcrumbBack?: () => void;
  onSelectTerm?: (term: string) => void;
  onPressFolderItem?: (item: FolderEntry) => boolean;
}

const emptyPagination: TVGridPagination = {
  fetchNextPage: () =>
    Promise.resolve(
      {} as Awaited<ReturnType<TVGridPagination["fetchNextPage"]>>,
    ),
  hasNextPage: false,
  isFetching: false,
  isFetchingNextPage: false,
  isFetchNextPageError: false,
};

export function useTVLibraryCategoryData({
  libraryId,
  library,
  activeTab,
  sortBy,
  sortOrder,
  serverVersion,
}: UseTVLibraryCategoryDataParams): TVCategoryTabData {
  const { t } = useTranslation();
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const collectionType = library?.CollectionType;

  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [folderStack, setFolderStack] = useState<FolderEntry[]>([]);

  useEffect(() => {
    setSelectedGenre(null);
    setSelectedTag(null);
    setFolderStack([]);
  }, [libraryId]);

  const selectedTaxonomyValue =
    activeTab === "genres"
      ? selectedGenre
      : activeTab === "tags"
        ? selectedTag
        : null;

  const handlePopLevel = useCallback((): boolean => {
    if (activeTab === "genres" && selectedGenre) {
      setSelectedGenre(null);
      return true;
    }
    if (activeTab === "tags" && selectedTag) {
      setSelectedTag(null);
      return true;
    }
    if (activeTab === "folders" && folderStack.length > 0) {
      setFolderStack((previous) => previous.slice(0, -1));
      return true;
    }
    return false;
  }, [activeTab, folderStack.length, selectedGenre, selectedTag]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () =>
        handlePopLevel(),
      );
      return () => sub.remove();
    }, [handlePopLevel]),
  );

  const continueQuery = useQuery({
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
    enabled: activeTab === "continue" && !!api && !!user?.Id && !!libraryId,
  });

  const favoritesQuery = useInfiniteQuery({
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
    enabled: activeTab === "favorites" && !!api && !!user?.Id && !!libraryId,
  });

  const legacyFiltersQuery = useQuery({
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
          .sort((left, right) => right - left)
          .map(String),
        Tags: response.data.Tags ?? [],
      };
    },
    enabled:
      (activeTab === "genres" || activeTab === "tags") &&
      !!api &&
      !!user?.Id &&
      !!libraryId,
    staleTime: 5 * 60 * 1000,
  });

  const taxonomyKind = activeTab === "tags" ? "tags" : "genres";
  const taxonomyItemsQuery = useInfiniteQuery({
    queryKey: [
      "hills-library-taxonomy-items",
      libraryId,
      taxonomyKind,
      selectedTaxonomyValue,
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
      if (!api || !user?.Id || !selectedTaxonomyValue) return null;
      const response = await getLibraryApi(api).getItems({
        userId: user.Id,
        parentId: libraryId,
        recursive: true,
        includeItemTypes: getLibraryItemTypes(collectionType),
        genres: taxonomyKind === "genres" ? [selectedTaxonomyValue] : undefined,
        tags: taxonomyKind === "tags" ? [selectedTaxonomyValue] : undefined,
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
    enabled:
      (activeTab === "genres" || activeTab === "tags") &&
      !!selectedTaxonomyValue &&
      !!api &&
      !!user?.Id &&
      !!libraryId,
  });

  const collectionsQuery = useInfiniteQuery({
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
    enabled: activeTab === "collections" && !!api && !!user?.Id && !!libraryId,
  });

  const currentFolder = folderStack.at(-1) ?? library ?? undefined;
  const folderId = currentFolder?.Id ?? libraryId;
  const virtualChildren =
    currentFolder && isVirtualFolder(currentFolder)
      ? currentFolder.virtualChildren
      : undefined;

  const foldersQuery = useInfiniteQuery({
    queryKey: ["library-items", libraryId, "folders", folderId, user?.Id],
    queryFn: async ({ pageParam }) => {
      if (!api || !user?.Id || !currentFolder) return null;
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
    enabled:
      activeTab === "folders" &&
      !virtualChildren &&
      !!api &&
      !!user?.Id &&
      !!currentFolder &&
      !!folderId,
  });

  const favoriteItems = useMemo(
    () =>
      (favoritesQuery.data?.pages
        .flatMap((page) => page?.Items)
        .filter(Boolean) as BaseItemDto[] | undefined) ?? [],
    [favoritesQuery.data],
  );

  const taxonomyItems = useMemo(
    () =>
      (taxonomyItemsQuery.data?.pages
        .flatMap((page) => page?.Items)
        .filter(Boolean) as BaseItemDto[] | undefined) ?? [],
    [taxonomyItemsQuery.data],
  );

  const collectionItems = useMemo(
    () =>
      (collectionsQuery.data?.pages
        .flatMap((page) => page?.Items)
        .filter(Boolean) as BaseItemDto[] | undefined) ?? [],
    [collectionsQuery.data],
  );

  const folderItems = useMemo(
    () =>
      currentFolder
        ? folderEntries(
            virtualChildren ??
              foldersQuery.data?.pages.flatMap((page) => page?.entries ?? []) ??
              [],
            currentFolder,
          )
        : [],
    [currentFolder, foldersQuery.data, virtualChildren],
  );

  const onPressFolderItem = useCallback((entry: FolderEntry): boolean => {
    if (entry.Id && isDirectory(entry)) {
      setFolderStack((previous) => [...previous, entry]);
      return true;
    }
    return false;
  }, []);

  if (activeTab === "continue") {
    const items = continueQuery.data ?? [];
    return {
      mode: "items",
      items,
      terms: [],
      orientation: "horizontal",
      fileNamesOnly: false,
      isLoading: continueQuery.isLoading,
      pagination: emptyPagination,
      resultKey: `continue:${libraryId}`,
      totalCount: items.length,
    };
  }

  if (activeTab === "favorites") {
    return {
      mode: "items",
      items: favoriteItems,
      terms: [],
      orientation: "vertical",
      fileNamesOnly: false,
      isLoading: favoritesQuery.isLoading,
      pagination: favoritesQuery,
      resultKey: `favorites:${libraryId}:${sortBy}:${sortOrder}`,
      totalCount:
        favoritesQuery.data?.pages[0]?.TotalRecordCount ?? favoriteItems.length,
    };
  }

  if (activeTab === "genres" || activeTab === "tags") {
    if (selectedTaxonomyValue) {
      return {
        mode: "items",
        items: taxonomyItems,
        terms: [],
        orientation: "vertical",
        fileNamesOnly: false,
        isLoading: taxonomyItemsQuery.isLoading,
        pagination: taxonomyItemsQuery,
        resultKey: `${taxonomyKind}:${selectedTaxonomyValue}:${sortBy}:${sortOrder}`,
        totalCount:
          taxonomyItemsQuery.data?.pages[0]?.TotalRecordCount ??
          taxonomyItems.length,
        breadcrumbLabel: selectedTaxonomyValue,
        breadcrumbTestID: `tv-taxonomy-back-${taxonomyKind}`,
        onBreadcrumbBack: () =>
          taxonomyKind === "genres"
            ? setSelectedGenre(null)
            : setSelectedTag(null),
      };
    }
    const terms =
      (taxonomyKind === "genres"
        ? legacyFiltersQuery.data?.Genres
        : legacyFiltersQuery.data?.Tags) ?? [];
    return {
      mode: "terms",
      items: [],
      terms,
      orientation: "vertical",
      fileNamesOnly: false,
      isLoading: legacyFiltersQuery.isLoading,
      pagination: emptyPagination,
      resultKey: `${taxonomyKind}:list:${libraryId}`,
      totalCount: terms.length,
      onSelectTerm: (term) =>
        taxonomyKind === "genres"
          ? setSelectedGenre(term)
          : setSelectedTag(term),
    };
  }

  if (activeTab === "collections") {
    return {
      mode: "items",
      items: collectionItems,
      terms: [],
      orientation: "vertical",
      fileNamesOnly: false,
      isLoading: collectionsQuery.isLoading,
      pagination: collectionsQuery,
      resultKey: `collections:${libraryId}`,
      totalCount:
        collectionsQuery.data?.pages[0]?.TotalRecordCount ??
        collectionItems.length,
    };
  }

  return {
    mode: "items",
    items: folderItems,
    terms: [],
    orientation: "vertical",
    fileNamesOnly: true,
    isLoading: !virtualChildren && foldersQuery.isLoading,
    pagination: virtualChildren ? emptyPagination : foldersQuery,
    resultKey: `folders:${folderId}`,
    totalCount:
      virtualChildren || !foldersQuery.hasNextPage
        ? folderItems.length
        : undefined,
    breadcrumbLabel:
      folderStack.length > 0
        ? (currentFolder?.Name ?? t("library.folders_root"))
        : undefined,
    breadcrumbTestID: "tv-folder-back-btn",
    onBreadcrumbBack:
      folderStack.length > 0
        ? () => setFolderStack((previous) => previous.slice(0, -1))
        : undefined,
    onPressFolderItem,
  };
}

export const TVTaxonomyTermCard: React.FC<{
  kind: "genres" | "tags";
  term: string;
  width: number;
  onPress: () => void;
}> = ({ kind, term, width, onPress }) => {
  const typography = useScaledTVTypography();
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      testID={`tv-taxonomy-${kind}-${term}`}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        width,
        flexDirection: "row",
        alignItems: "center",
        gap: scaleSize(14),
        paddingHorizontal: scaleSize(22),
        paddingVertical: scaleSize(20),
        borderRadius: scaleSize(16),
        backgroundColor: focused ? HillsTheme.accentSolid : HillsTheme.surface,
        borderWidth: focused ? scaleSize(3) : 1,
        borderColor: focused ? HillsTheme.accentSolid : HillsTheme.border,
      }}
    >
      <Ionicons
        name={kind === "genres" ? "film-outline" : "pricetag-outline"}
        size={scaleSize(24)}
        color={focused ? HillsTheme.accentForeground : HillsTheme.textSecondary}
      />
      <Text
        numberOfLines={1}
        style={{
          flex: 1,
          fontSize: typography.callout,
          fontWeight: "600",
          color: focused ? HillsTheme.accentForeground : HillsTheme.textPrimary,
        }}
      >
        {term}
      </Text>
      <Ionicons
        name='chevron-forward'
        size={scaleSize(20)}
        color={focused ? HillsTheme.accentForeground : HillsTheme.textMuted}
      />
    </Pressable>
  );
};

export const TVCategorySubHeader: React.FC<{
  breadcrumbLabel?: string;
  breadcrumbTestID?: string;
  onBreadcrumbBack?: () => void;
  totalCount?: number;
}> = ({ breadcrumbLabel, breadcrumbTestID, onBreadcrumbBack, totalCount }) => {
  const { t } = useTranslation();
  const typography = useScaledTVTypography();

  if (!breadcrumbLabel && typeof totalCount !== "number") return null;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: scaleSize(16),
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {breadcrumbLabel && onBreadcrumbBack ? (
          <TVButton variant='glass' onPress={onBreadcrumbBack}>
            <View
              testID={breadcrumbTestID}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: scaleSize(8),
              }}
            >
              <Ionicons
                name='chevron-back'
                size={scaleSize(22)}
                color={HillsTheme.textPrimary}
              />
              <Text
                numberOfLines={1}
                style={{
                  fontSize: typography.callout,
                  fontWeight: "600",
                  color: HillsTheme.textPrimary,
                  maxWidth: scaleSize(420),
                }}
              >
                {breadcrumbLabel}
              </Text>
            </View>
          </TVButton>
        ) : null}
      </View>
      {typeof totalCount === "number" ? (
        <Text
          testID='tv-library-item-count'
          style={{
            fontSize: typography.callout,
            color: HillsTheme.textSecondary,
          }}
        >
          {t("library.items_count", { count: totalCount })}
        </Text>
      ) : null}
    </View>
  );
};
