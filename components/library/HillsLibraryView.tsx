import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { FlashList } from "@shopify/flash-list";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useAtom } from "jotai";
import type React from "react";
import {
  type ComponentType,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import type {
  PagerViewOnPageSelectedEvent,
  PagerViewProps,
  PagerViewRef,
} from "react-native-pager-view";
import { useCardGrid } from "@/components/cards/useCardGrid";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import { AlphabetRail } from "@/components/library/AlphabetRail";
import {
  CollectionsTabPage,
  ContinueWatchingTabPage,
  FavoritesTabPage,
  FoldersTabPage,
  TaxonomyTabPage,
} from "@/components/library/HillsLibraryCategoryPages";
import {
  HillsLibraryFilterSheet,
  type LanguageFilterSectionEntry,
} from "@/components/library/HillsLibraryFilterSheet";
import { HillsLibraryTabBar } from "@/components/library/HillsLibraryTabBar";
import {
  type ActiveFilterChip,
  formatFilterStateLabel,
  HillsLibraryToolbar,
} from "@/components/library/HillsLibraryToolbar";
import {
  FLOATING_TAB_BAR_BOTTOM_GAP,
  FLOATING_TAB_BAR_CLEARANCE,
  FLOATING_TAB_BAR_HEIGHT,
} from "@/constants/BottomNav";
import { useOrientation } from "@/hooks/useOrientation";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";
import { useGlobalModal } from "@/providers/GlobalModalProvider";
import {
  type FilterByOption,
  libraryGridDensityAtom,
  SortByOption,
  type SortOption,
  type SortOrderOption,
} from "@/utils/atoms/filters";
import { getLanguageFilterLabel } from "@/utils/jellyfin/languageFilters";
import {
  countActiveLibraryFilters,
  getHillsLibraryTabs,
  type HillsLibraryTab,
  nextLibraryGridDensity,
  normalizeLibraryGridDensity,
  resolveLibraryGridCardKind,
  resolveLibraryGridColumns,
} from "@/utils/library/hillsLibraryTabs";

// `react-native-pager-view` is excluded from TV builds in react-native.config.js.
// Resolve lazily behind `!Platform.isTV` so TV bundles never load it and specs
// that flip `Platform.isTV` between tests still see the right view.
type PagerComponentType = ComponentType<
  PagerViewProps & { ref?: React.Ref<PagerViewRef> }
>;

const getPagerViewComponent = (): PagerComponentType =>
  Platform.isTV
    ? (View as unknown as PagerComponentType)
    : require("react-native-pager-view").default;

interface Props {
  libraryId: string;
  library: BaseItemDto;
  flatData: BaseItemDto[];
  totalCount?: number;
  isLoading: boolean;
  hasNextPage: boolean;
  fetchNextPage: () => void;
  listKey: string;
  posterOpacity: number;
  sortBy: SortByOption;
  sortOrder: SortOrderOption;
  sortOptions: SortOption[];
  filterBy: FilterByOption[];
  playStateOptions: { key: FilterByOption; value: string }[];
  selectedGenres: string[];
  selectedYears: string[];
  selectedTags: string[];
  selectedOfficialRatings: string[];
  selectedAudioLanguages: string[];
  selectedSubtitleLanguages: string[];
  languageFilterEntries: LanguageFilterSectionEntry[];
  setSortBy: (values: SortByOption[]) => void;
  setSortOrder: (values: SortOrderOption[]) => void;
  setFilter: (values: FilterByOption[]) => void;
  setGenres: (values: string[]) => void;
  setYears: (values: string[]) => void;
  setTags: (values: string[]) => void;
  setOfficialRatings: (values: string[]) => void;
  setAudioLanguages: (values: string[]) => void;
  setSubtitleLanguages: (values: string[]) => void;
  canQueue: boolean;
  onShuffleQueue: () => void;
  isShuffleStarting: boolean;
  canJumpToLetter: boolean;
  jumpLetter: string | null;
  onJumpToLetter: (letter: string) => void;
  serverVersion?: string | null;
}

/**
 * Mobile Hills-aligned library detail page (`ViewScreen`):
 * - Top horizontal capsule tabs (All / Continue Watching / Favorites / Genres /
 *   Tags / Collections / Folders)
 * - Native horizontal swipe via `PagerView` synced with the tab bar
 * - Compact single-row Hills toolbar (sort order, sort by, grid density,
 *   unified filter sheet, shuffle, item count)
 */
export const HillsLibraryView: React.FC<Props> = ({
  libraryId,
  library,
  flatData,
  totalCount,
  isLoading,
  hasNextPage,
  fetchNextPage,
  listKey,
  posterOpacity,
  sortBy,
  sortOrder,
  sortOptions,
  filterBy,
  playStateOptions,
  selectedGenres,
  selectedYears,
  selectedTags,
  selectedOfficialRatings,
  selectedAudioLanguages,
  selectedSubtitleLanguages,
  languageFilterEntries,
  setSortBy,
  setSortOrder,
  setFilter,
  setGenres,
  setYears,
  setTags,
  setOfficialRatings,
  setAudioLanguages,
  setSubtitleLanguages,
  canQueue,
  onShuffleQueue,
  isShuffleStarting,
  canJumpToLetter,
  jumpLetter,
  onJumpToLetter,
  serverVersion,
}) => {
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const { orientation } = useOrientation();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const androidHeaderPadding = useAndroidHeaderPadding();
  const { showModal, hideModal } = useGlobalModal();

  const [gridDensity, setGridDensity] = useAtom(libraryGridDensityAtom);
  const normalizedGridDensity = useMemo(
    () => normalizeLibraryGridDensity(gridDensity),
    [gridDensity],
  );
  const nrOfCols = useMemo(
    () => resolveLibraryGridColumns(windowWidth, normalizedGridDensity),
    [windowWidth, normalizedGridDensity],
  );
  const gridCardKind = useMemo(
    () => resolveLibraryGridCardKind(normalizedGridDensity),
    [normalizedGridDensity],
  );

  const tabs = useMemo(() => getHillsLibraryTabs(library), [library]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<HillsLibraryTab>>(
    () => new Set<HillsLibraryTab>(["all"]),
  );
  const pagerRef = useRef<PagerViewRef>(null);
  const previousLibraryIdRef = useRef(libraryId);

  useEffect(() => {
    if (previousLibraryIdRef.current === libraryId) return;
    previousLibraryIdRef.current = libraryId;
    setActiveIndex(0);
    setVisitedTabs(new Set<HillsLibraryTab>(["all"]));
    pagerRef.current?.setPageWithoutAnimation?.(0);
  }, [libraryId]);

  const activeTab: HillsLibraryTab = tabs[activeIndex] ?? "all";

  const markTabVisited = useCallback((tab: HillsLibraryTab) => {
    setVisitedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
  }, []);

  const handleSelectTab = useCallback(
    (tab: HillsLibraryTab) => {
      const nextIndex = tabs.indexOf(tab);
      if (nextIndex < 0) return;
      markTabVisited(tab);
      setActiveIndex(nextIndex);
      pagerRef.current?.setPage(nextIndex);
    },
    [markTabVisited, tabs],
  );

  const handlePageSelected = useCallback(
    (event: PagerViewOnPageSelectedEvent) => {
      const nextIndex = event.nativeEvent.position;
      const tab = tabs[nextIndex];
      if (!tab) return;
      markTabVisited(tab);
      setActiveIndex(nextIndex);
    },
    [markTabVisited, tabs],
  );

  const handleToggleGridDensity = useCallback(() => {
    setGridDensity((current) => nextLibraryGridDensity(current));
  }, [setGridDensity]);

  const handleResetFiltersOnly = useCallback(() => {
    setFilter([]);
    setGenres([]);
    setYears([]);
    setTags([]);
    setOfficialRatings([]);
    setAudioLanguages([]);
    setSubtitleLanguages([]);
  }, [
    setAudioLanguages,
    setFilter,
    setGenres,
    setOfficialRatings,
    setSubtitleLanguages,
    setTags,
    setYears,
  ]);

  const activeFilterCount = useMemo(
    () =>
      countActiveLibraryFilters({
        filterBy,
        genres: selectedGenres,
        years: selectedYears,
        tags: selectedTags,
        officialRatings: selectedOfficialRatings,
        audioLanguages: selectedAudioLanguages,
        subtitleLanguages: selectedSubtitleLanguages,
      }),
    [
      filterBy,
      selectedGenres,
      selectedYears,
      selectedTags,
      selectedOfficialRatings,
      selectedAudioLanguages,
      selectedSubtitleLanguages,
    ],
  );

  const activeFilterChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];

    for (const state of filterBy) {
      chips.push({
        key: `state:${state}`,
        label: formatFilterStateLabel(t, state),
        onRemove: () => setFilter([]),
      });
    }
    for (const genre of selectedGenres) {
      chips.push({
        key: `genre:${genre}`,
        label: genre,
        onRemove: () => setGenres(selectedGenres.filter((g) => g !== genre)),
      });
    }
    for (const year of selectedYears) {
      chips.push({
        key: `year:${year}`,
        label: year,
        onRemove: () => setYears(selectedYears.filter((y) => y !== year)),
      });
    }
    for (const tag of selectedTags) {
      chips.push({
        key: `tag:${tag}`,
        label: tag,
        onRemove: () => setTags(selectedTags.filter((item) => item !== tag)),
      });
    }
    for (const rating of selectedOfficialRatings) {
      chips.push({
        key: `rating:${rating}`,
        label: rating,
        onRemove: () =>
          setOfficialRatings(
            selectedOfficialRatings.filter((r) => r !== rating),
          ),
      });
    }
    for (const entry of languageFilterEntries) {
      for (const lang of entry.selected) {
        chips.push({
          key: `${entry.key}:${lang}`,
          label: getLanguageFilterLabel(entry.options, lang),
          onRemove: () => entry.set(entry.selected.filter((l) => l !== lang)),
        });
      }
    }

    return chips;
  }, [
    filterBy,
    languageFilterEntries,
    selectedGenres,
    selectedOfficialRatings,
    selectedTags,
    selectedYears,
    setFilter,
    setGenres,
    setOfficialRatings,
    setTags,
    setYears,
    t,
  ]);

  const handleOpenFilterSheet = useCallback(() => {
    showModal(
      <HillsLibraryFilterSheet
        libraryId={libraryId}
        collectionType={library.CollectionType}
        playStateOptions={playStateOptions}
        initialFilterBy={filterBy}
        initialGenres={selectedGenres}
        initialYears={selectedYears}
        initialTags={selectedTags}
        initialOfficialRatings={selectedOfficialRatings}
        languageFilterEntries={languageFilterEntries}
        onChangeFilterBy={setFilter}
        onChangeGenres={setGenres}
        onChangeYears={setYears}
        onChangeTags={setTags}
        onChangeOfficialRatings={setOfficialRatings}
        onResetFilters={handleResetFiltersOnly}
        onClose={hideModal}
      />,
    );
  }, [
    filterBy,
    handleResetFiltersOnly,
    hideModal,
    languageFilterEntries,
    library.CollectionType,
    libraryId,
    playStateOptions,
    selectedGenres,
    selectedOfficialRatings,
    selectedTags,
    selectedYears,
    setFilter,
    setGenres,
    setOfficialRatings,
    setTags,
    setYears,
    showModal,
  ]);

  const handleShuffle = useCallback(() => {
    if (canQueue && flatData.length > 0) {
      onShuffleQueue();
      return;
    }
    setSortBy([SortByOption.Random]);
  }, [canQueue, flatData.length, onShuffleQueue, setSortBy]);

  const grid = useCardGrid({
    items: flatData,
    columns: nrOfCols,
    kind: gridCardKind,
    showParentTitle: true,
    enableActionSheet: true,
  });

  const topHeaderClearance =
    headerHeight > 0
      ? headerHeight
      : androidHeaderPadding > 0
        ? androidHeaderPadding
        : insets.top;

  const PagerViewComponent = getPagerViewComponent();

  return (
    <View style={[styles.root, { paddingTop: topHeaderClearance }]}>
      <HillsLibraryTabBar
        tabs={tabs}
        activeTab={activeTab}
        onSelect={handleSelectTab}
      />

      <PagerViewComponent
        ref={pagerRef}
        testID='hills-library-pager'
        style={styles.pager}
        initialPage={0}
        onPageSelected={handlePageSelected}
      >
        {tabs.map((tab) => {
          const isVisited = visitedTabs.has(tab);

          if (tab === "all") {
            return (
              <View key={tab} style={styles.page}>
                <HillsLibraryToolbar
                  sortBy={sortBy}
                  sortOrder={sortOrder}
                  sortOptions={sortOptions}
                  onChangeSortBy={(next) => setSortBy([next])}
                  onChangeSortOrder={(next) => setSortOrder([next])}
                  gridDensity={normalizedGridDensity}
                  onToggleGridDensity={handleToggleGridDensity}
                  onOpenFilterSheet={handleOpenFilterSheet}
                  onShuffle={handleShuffle}
                  shuffleDisabled={canQueue && isShuffleStarting}
                  activeFilterCount={activeFilterCount}
                  activeFilterChips={activeFilterChips}
                  onResetFilters={handleResetFiltersOnly}
                  totalCount={totalCount}
                />

                <View style={styles.listContainer}>
                  <FlashList
                    key={`${orientation}|${gridCardKind}|${nrOfCols}|${listKey}`}
                    style={{ opacity: posterOpacity }}
                    ListEmptyComponent={
                      <View style={styles.emptyBox}>
                        {isLoading ? (
                          <Loader />
                        ) : (
                          <Text className='font-bold text-xl text-neutral-500'>
                            {t("library.no_results")}
                          </Text>
                        )}
                      </View>
                    }
                    data={grid.data}
                    renderItem={grid.renderItem}
                    extraData={[orientation, gridCardKind, nrOfCols]}
                    keyExtractor={grid.keyExtractor}
                    numColumns={nrOfCols}
                    onEndReached={() => {
                      if (hasNextPage) {
                        fetchNextPage();
                      }
                    }}
                    onEndReachedThreshold={1}
                    contentContainerStyle={{
                      paddingBottom: insets.bottom + FLOATING_TAB_BAR_CLEARANCE,
                      paddingLeft: insets.left,
                      paddingRight: insets.right,
                    }}
                    ItemSeparatorComponent={() => (
                      <View style={{ height: grid.rowGap }} />
                    )}
                  />
                  {canJumpToLetter && activeTab === "all" && (
                    <AlphabetRail
                      active={jumpLetter}
                      onSelect={onJumpToLetter}
                      style={{
                        top: 0,
                        bottom:
                          FLOATING_TAB_BAR_HEIGHT +
                          FLOATING_TAB_BAR_BOTTOM_GAP +
                          insets.bottom,
                        right: insets.right,
                      }}
                      clearTop={0}
                    />
                  )}
                </View>
              </View>
            );
          }

          return (
            <View key={tab} style={styles.page}>
              {isVisited && tab === "continue" && (
                <ContinueWatchingTabPage
                  libraryId={libraryId}
                  library={library}
                  columns={nrOfCols}
                  cardKind={gridCardKind}
                  active={isVisited}
                />
              )}
              {isVisited && tab === "favorites" && (
                <FavoritesTabPage
                  libraryId={libraryId}
                  library={library}
                  columns={nrOfCols}
                  cardKind={gridCardKind}
                  active={isVisited}
                  sortBy={sortBy}
                  sortOrder={sortOrder}
                  serverVersion={serverVersion}
                />
              )}
              {isVisited && (tab === "genres" || tab === "tags") && (
                <TaxonomyTabPage
                  libraryId={libraryId}
                  library={library}
                  columns={nrOfCols}
                  cardKind={gridCardKind}
                  active={isVisited}
                  kind={tab}
                  sortBy={sortBy}
                  sortOrder={sortOrder}
                  serverVersion={serverVersion}
                />
              )}
              {isVisited && tab === "collections" && (
                <CollectionsTabPage
                  libraryId={libraryId}
                  library={library}
                  columns={nrOfCols}
                  cardKind={gridCardKind}
                  active={isVisited}
                />
              )}
              {isVisited && tab === "folders" && (
                <FoldersTabPage
                  libraryId={libraryId}
                  library={library}
                  columns={nrOfCols}
                  cardKind={gridCardKind}
                  active={isVisited}
                />
              )}
            </View>
          );
        })}
      </PagerViewComponent>

      {grid.actionSheet}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  pager: {
    flex: 1,
  },
  page: {
    flex: 1,
  },
  listContainer: {
    flex: 1,
  },
  emptyBox: {
    flex: 1,
    paddingTop: 72,
    alignItems: "center",
    justifyContent: "center",
  },
});
