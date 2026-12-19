import type {
  BaseItemDto,
  BaseItemDtoQueryResult,
  ItemFilter,
} from "@jellyfin/sdk/lib/generated-client/models";
import { getLibraryApi } from "@jellyfin/sdk/lib/utils/api";
import {
  keepPreviousData,
  useInfiniteQuery,
  useIsFetching,
  useQuery,
} from "@tanstack/react-query";
import {
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
} from "expo-router";
import { useAtom, useSetAtom } from "jotai";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Platform, View } from "react-native";
import { HeaderButton } from "@/components/common/HeaderButton";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import { HillsLibraryView } from "@/components/library/HillsLibraryView";
import { LibraryPlayButtons } from "@/components/library/LibraryPlayButtons";
import {
  TVLibraryContent,
  TVLibraryNotFound,
} from "@/components/library/TVLibraryContent";
import useRouter from "@/hooks/useAppRouter";
import { useLanguageFilters } from "@/hooks/useLanguageFilters";
import { useLibraryFilters } from "@/hooks/useLibraryFilters";
import { useLibraryPlayQueue } from "@/hooks/useLibraryPlayQueue";
import { useLibraryTabs } from "@/hooks/useLibraryTabs";
import { useRefreshLibraryOnFocus } from "@/hooks/useRefreshLibraryOnFocus";
import { useServerVersion } from "@/hooks/useServerVersion";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import {
  audioLanguageFilterAtom,
  audioLanguagePreferenceAtom,
  FilterByOption,
  FilterByPreferenceAtom,
  filterByAtom,
  filterOwnerAtom,
  genreFilterAtom,
  genrePreferenceAtom,
  getFilterByPreference,
  getMultiFilterPreference,
  getSortByPreference,
  getSortOrderPreference,
  officialRatingFilterAtom,
  officialRatingPreferenceAtom,
  SortByOption,
  SortOrderOption,
  sortByAtom,
  sortByPreferenceAtom,
  sortOptionsFor,
  sortOrderAtom,
  sortOrderPreferenceAtom,
  subtitleLanguageFilterAtom,
  subtitleLanguagePreferenceAtom,
  tagPreferenceAtom,
  tagsFilterAtom,
  useFilterOptions,
  yearFilterAtom,
  yearPreferenceAtom,
} from "@/utils/atoms/filters";
import { alphabetJumpParams } from "@/utils/jellyfin/alphabetJump";
import { describeValueShape, isJellyfinId } from "@/utils/jellyfin/itemId";
import { withSelectedLanguages } from "@/utils/jellyfin/languageFilters";
import { nextStartIndex } from "@/utils/jellyfin/search";
import { supportsNameBounds } from "@/utils/jellyfin/serverVersion";
import { groupLibraryItems } from "@/utils/library/groupLibraryItems";
import {
  buildLibraryItemsQuery,
  isQueueableLibrary,
  type LibraryItemsFilter,
  libraryLanguageOptions,
} from "@/utils/library/libraryItemsQuery";
import {
  getLibraryTabFilters,
  getLibraryTabQuery,
  isLibraryTabCountQueryKey,
  libraryTabUsesFilterBar,
} from "@/utils/library/libraryTabs";
import { writeToLog } from "@/utils/log";

/** Items per request of the grid; more load as the list is scrolled. */
const PAGE_SIZE = 36;
const OUTGOING_LIST_OPACITY = 0.4;

const LibraryPage = () => {
  const searchParams = useLocalSearchParams() as {
    libraryId: string;
    sortBy?: string;
    sortOrder?: string;
    filterBy?: string;
    fromSeeAll?: string;
  };
  const { libraryId, fromSeeAll } = searchParams;

  const [api] = useAtom(apiAtom);
  const [user] = useAtom(userAtom);

  const [selectedGenres, setSelectedGenres] = useAtom(genreFilterAtom);
  const [selectedOfficialRatings, setSelectedOfficialRatings] = useAtom(
    officialRatingFilterAtom,
  );
  const [selectedYears, setSelectedYears] = useAtom(yearFilterAtom);
  const [selectedTags, setSelectedTags] = useAtom(tagsFilterAtom);
  const [selectedAudioLanguages, setSelectedAudioLanguages] = useAtom(
    audioLanguageFilterAtom,
  );
  const [selectedSubtitleLanguages, setSelectedSubtitleLanguages] = useAtom(
    subtitleLanguageFilterAtom,
  );
  const [sortBy, _setSortBy] = useAtom(sortByAtom);
  const [filterBy, _setFilterBy] = useAtom(filterByAtom);
  const [sortOrder, _setSortOrder] = useAtom(sortOrderAtom);
  const setFilterOwner = useSetAtom(filterOwnerAtom);
  // What the item query runs on. The atoms above are shared with every other
  // library screen and only hold this library's selection once the focus
  // effect below has written it, so the query waits for that instead of
  // fetching with whatever they held before. Covered by
  // hooks/useLibraryFilters.test.tsx.
  const ownFilters = useLibraryFilters(libraryId);
  const [sortByPreference, setSortByPreference] = useAtom(sortByPreferenceAtom);
  const [filterByPreference, setFilterByPreference] = useAtom(
    FilterByPreferenceAtom,
  );
  const [sortOrderPreference, setOrderByPreference] = useAtom(
    sortOrderPreferenceAtom,
  );
  const [genrePreference, setGenrePreference] = useAtom(genrePreferenceAtom);
  const [officialRatingPreference, setOfficialRatingPreference] = useAtom(
    officialRatingPreferenceAtom,
  );
  const [yearPreference, setYearPreference] = useAtom(yearPreferenceAtom);
  const [tagPreference, setTagPreference] = useAtom(tagPreferenceAtom);
  const [audioLanguagePreference, setAudioLanguagePreference] = useAtom(
    audioLanguagePreferenceAtom,
  );
  const [subtitleLanguagePreference, setSubtitleLanguagePreference] = useAtom(
    subtitleLanguagePreferenceAtom,
  );

  // Fallback refresh for newly added content when returning to the library
  // (primary path is the LibraryChanged WebSocket event).
  useRefreshLibraryOnFocus();

  const { t } = useTranslation();
  const router = useRouter();

  // The "See All" params describe how to open the screen, not a state to hold:
  // once applied, a reset (or any later run of this effect) has to be free to
  // move away from them, so they only win on the run that first sees them.
  const appliedUrlParamsRef = useRef<string | null>(null);

  // Restoring on focus rather than on mount: every filter atom is global and
  // shared by all library screens, so a sibling library that mounts on top
  // overwrites them. The stack keeps this screen mounted, so a mount effect
  // never runs again and the wrong library's filters stay applied.
  useFocusEffect(
    useCallback(() => {
      const urlParamsKey = `${searchParams.sortBy ?? ""}|${
        searchParams.sortOrder ?? ""
      }|${searchParams.filterBy ?? ""}`;
      const urlParamsAreNew = appliedUrlParamsRef.current !== urlParamsKey;
      appliedUrlParamsRef.current = urlParamsKey;

      const urlSortBy = urlParamsAreNew
        ? (searchParams.sortBy as SortByOption | undefined)
        : undefined;
      const urlSortOrder = urlParamsAreNew
        ? (searchParams.sortOrder as SortOrderOption | undefined)
        : undefined;
      const urlFilterBy = urlParamsAreNew
        ? (searchParams.filterBy as FilterByOption | undefined)
        : undefined;

      // Apply sortOrder: URL param > saved preference > default
      if (
        urlSortOrder &&
        Object.values(SortOrderOption).includes(urlSortOrder)
      ) {
        _setSortOrder([urlSortOrder]);
      } else {
        const sop = getSortOrderPreference(libraryId, sortOrderPreference);
        _setSortOrder([sop || SortOrderOption.Ascending]);
      }

      // Apply sortBy: URL param > saved preference > default
      if (urlSortBy && Object.values(SortByOption).includes(urlSortBy)) {
        _setSortBy([urlSortBy]);
      } else {
        const obp = getSortByPreference(libraryId, sortByPreference);
        _setSortBy([obp || SortByOption.SortName]);
      }

      // Apply filterBy: URL param > saved preference > default
      if (urlFilterBy && Object.values(FilterByOption).includes(urlFilterBy)) {
        _setFilterBy([urlFilterBy]);
      } else {
        const fp = getFilterByPreference(libraryId, filterByPreference);
        _setFilterBy(fp ? [fp] : []);
      }

      // Genres / ratings / years / tags / languages have no URL params, only the
      // per-library memory.
      setSelectedGenres(getMultiFilterPreference(libraryId, genrePreference));
      setSelectedOfficialRatings(
        getMultiFilterPreference(libraryId, officialRatingPreference),
      );
      setSelectedYears(getMultiFilterPreference(libraryId, yearPreference));
      setSelectedTags(getMultiFilterPreference(libraryId, tagPreference));
      setSelectedAudioLanguages(
        getMultiFilterPreference(libraryId, audioLanguagePreference),
      );
      setSelectedSubtitleLanguages(
        getMultiFilterPreference(libraryId, subtitleLanguagePreference),
      );

      // Last, and in the same batch: from here on the atoms are this library's.
      setFilterOwner(libraryId);
    }, [
      libraryId,
      sortOrderPreference,
      sortByPreference,
      _setSortOrder,
      _setSortBy,
      filterByPreference,
      _setFilterBy,
      genrePreference,
      officialRatingPreference,
      yearPreference,
      tagPreference,
      audioLanguagePreference,
      subtitleLanguagePreference,
      setSelectedGenres,
      setSelectedOfficialRatings,
      setSelectedYears,
      setSelectedTags,
      setSelectedAudioLanguages,
      setSelectedSubtitleLanguages,
      setFilterOwner,
      searchParams.sortBy,
      searchParams.sortOrder,
      searchParams.filterBy,
    ]),
  );

  // Functional updates across every setter: the Hills filter and sort sheets
  // stay open across multiple taps inside GlobalModal and keep calling the
  // callbacks captured when the sheet opened.
  const setSortBy = useCallback(
    (nextSortBy: SortByOption[]) => {
      setSortByPreference((saved) => ({
        ...saved,
        [libraryId]: nextSortBy[0],
      }));
      _setSortBy(nextSortBy);
    },
    [libraryId, setSortByPreference, _setSortBy],
  );

  const setSortOrder = useCallback(
    (nextSortOrder: SortOrderOption[]) => {
      setOrderByPreference((saved) => ({
        ...saved,
        [libraryId]: nextSortOrder[0],
      }));
      _setSortOrder(nextSortOrder);
    },
    [libraryId, setOrderByPreference, _setSortOrder],
  );

  const setFilter = useCallback(
    (nextFilterBy: FilterByOption[]) => {
      setFilterByPreference((saved) => ({
        ...saved,
        [libraryId]: nextFilterBy[0],
      }));
      _setFilterBy(nextFilterBy);
    },
    [libraryId, setFilterByPreference, _setFilterBy],
  );

  const setGenres = useCallback(
    (genres: string[]) => {
      setGenrePreference((saved) => ({ ...saved, [libraryId]: genres }));
      setSelectedGenres(genres);
    },
    [libraryId, setGenrePreference, setSelectedGenres],
  );

  const setYears = useCallback(
    (years: string[]) => {
      setYearPreference((saved) => ({ ...saved, [libraryId]: years }));
      setSelectedYears(years);
    },
    [libraryId, setYearPreference, setSelectedYears],
  );

  const setTags = useCallback(
    (tags: string[]) => {
      setTagPreference((saved) => ({ ...saved, [libraryId]: tags }));
      setSelectedTags(tags);
    },
    [libraryId, setTagPreference, setSelectedTags],
  );

  // A functional update, unlike the setters above: the language sheet stays
  // open across picks and keeps calling the setter of the render that opened
  // it, so nothing here may be read from that render.
  const setAudioLanguages = useCallback(
    (languages: string[]) => {
      setAudioLanguagePreference((saved) => ({
        ...saved,
        [libraryId]: languages,
      }));
      setSelectedAudioLanguages(languages);
    },
    [libraryId, setAudioLanguagePreference, setSelectedAudioLanguages],
  );

  const setSubtitleLanguages = useCallback(
    (languages: string[]) => {
      setSubtitleLanguagePreference((saved) => ({
        ...saved,
        [libraryId]: languages,
      }));
      setSelectedSubtitleLanguages(languages);
    },
    [libraryId, setSubtitleLanguagePreference, setSelectedSubtitleLanguages],
  );

  // Functional, like the language setters: the phone chip's sheet stays open
  // across picks and keeps calling the setter of the render that opened it.
  const setOfficialRatings = useCallback(
    (ratings: string[]) => {
      setOfficialRatingPreference((saved) => ({
        ...saved,
        [libraryId]: ratings,
      }));
      setSelectedOfficialRatings(ratings);
    },
    [libraryId, setOfficialRatingPreference, setSelectedOfficialRatings],
  );

  const { data: library, isLoading: isLibraryLoading } = useQuery({
    queryKey: ["library", libraryId],
    queryFn: async () => {
      if (!api) return null;
      const response = await getLibraryApi(api).getItem({
        itemId: libraryId,
        userId: user?.Id,
      });
      return response.data;
    },
    enabled: !!api && !!user?.Id && !!libraryId,
    staleTime: 60 * 1000,
  });

  // Collections and playlists that hold items of this library (Jellyfin 12).
  // The policy is covered by utils/library/libraryTabs.test.ts, the counts by
  // hooks/useLibraryTabs.test.tsx.
  const tabState = useLibraryTabs(library);
  const { activeTab } = tabState;
  const hasFilterBar = libraryTabUsesFilterBar(activeTab);

  // Offered on Jellyfin 12+ and on movie, show or mixed libraries only. That
  // gates the buttons and the Filters2 call, not what is sent below: a
  // selection can only have been made through those buttons, an older server
  // ignores the parameters, and waiting for the version would send a first,
  // unfiltered request on a cold cache.
  const languageFilters = useLanguageFilters(library);
  // Shared with the language filters above: one request for both.
  const serverVersion = useServerVersion();

  // Only a TV library has episodes still to air. `/Shows/Upcoming` answers for
  // any parent, with nothing.
  const showUpcoming = library?.CollectionType === "tvshows";
  const openUpcoming = useCallback(() => {
    router.push({
      pathname: "/(auth)/upcoming",
      params: { parentId: libraryId },
    } as any);
  }, [router, libraryId]);

  const sortOptions = sortOptionsFor(library?.CollectionType);

  const navigation = useNavigation();
  useEffect(() => {
    navigation.setOptions({
      title: library?.Name || "",
    });
  }, [library]);

  // The filter atoms are global, and the collection or playlist opened from a
  // tab rewrites them while this screen stays mounted underneath. So the query
  // runs on the selection this library holds for itself, and a tab that
  // ignores the filter bar leaves even that out: it would refetch what it
  // already has and lose its scroll position.
  const filterKey =
    hasFilterBar && ownFilters
      ? [
          ownFilters.genres,
          ownFilters.officialRatings,
          ownFilters.years,
          ownFilters.tags,
          ownFilters.audioLanguages,
          ownFilters.subtitleLanguages,
          ownFilters.sortBy,
          ownFilters.sortOrder,
          ownFilters.filterBy,
        ]
      : [];

  // Identifies the result set on screen. A change of tab, filters or sort,
  // reset included, has to show its results from the top instead of staying
  // deep in the previous set, so the list is keyed by it and starts over.
  //
  // Scrolling the existing list to the top does not work on iOS: the header is
  // transparent and the system insets the list under it, React Native clamps
  // a scroll to offset 0, which is behind the header, and a list that has just
  // mounted has no inset yet to aim at.
  const filterSignature = [
    activeTab,
    ...filterKey.map((values) => values.join(",")),
  ].join("|");

  // The alphabet picker. A letter is a place in the list the tab and the
  // filters describe, so it is remembered with their signature and only
  // applies while they match it: another tab, or a list under other filters,
  // opens at its top. It belongs to the items tab, next to the sort it
  // depends on. The logic is covered by utils/jellyfin/alphabetJump.test.ts.
  const canJumpToLetter =
    hasFilterBar &&
    sortBy[0] === SortByOption.SortName &&
    supportsNameBounds(serverVersion);
  // `serial` tells one jump from the next, the same letter again included:
  // that is the way back to the first of its titles, so every jump starts the
  // list over the way a filter change does, through its key.
  const [jump, setJump] = useState<{
    letter: string;
    scope: string;
    serial: number;
  } | null>(null);
  const jumpLetter = jump?.scope === filterSignature ? jump.letter : null;
  const jumpTo = useCallback(
    (letter: string) =>
      setJump((previous) => ({
        letter,
        scope: filterSignature,
        serial: (previous?.serial ?? 0) + 1,
      })),
    [filterSignature],
  );
  const jumpParams = useMemo(
    () =>
      alphabetJumpParams(
        jumpLetter,
        ownFilters?.sortOrder[0] === SortOrderOption.Descending,
      ),
    [jumpLetter, ownFilters?.sortOrder],
  );

  // What the filter bar selects. The grid and the Play All / Shuffle queue
  // are both built from it, so they cannot drift apart. Null until the
  // library has a selection of its own: nothing is asked for before that.
  const libraryFilter = useMemo(
    (): LibraryItemsFilter | null =>
      ownFilters && {
        userId: user?.Id,
        libraryId,
        collectionType: library?.CollectionType,
        sortBy: ownFilters.sortBy[0],
        sortOrder: ownFilters.sortOrder[0],
        filterBy: ownFilters.filterBy as ItemFilter[],
        genres: ownFilters.genres,
        officialRatings: ownFilters.officialRatings,
        years: ownFilters.years,
        tags: ownFilters.tags,
        audioLanguages: ownFilters.audioLanguages,
        subtitleLanguages: ownFilters.subtitleLanguages,
        serverVersion,
      },
    [user?.Id, libraryId, library?.CollectionType, ownFilters, serverVersion],
  );

  const fetchItems = useCallback(
    async ({
      pageParam,
    }: {
      pageParam: number;
    }): Promise<BaseItemDtoQueryResult | null> => {
      if (!api || !library || !libraryFilter) return null;

      // The filter bar's part comes from the filter Play All queues from, so
      // the two cannot drift apart. A collections or playlists tab swaps it,
      // and the item type, for its own.
      const itemsQuery = buildLibraryItemsQuery(libraryFilter);
      const response = await getLibraryApi(api).getItems(
        {
          userId: itemsQuery.userId,
          parentId: itemsQuery.parentId,
          recursive: itemsQuery.recursive,
          ...getLibraryTabFilters(activeTab, itemsQuery),
          ...getLibraryTabQuery(activeTab, library, Platform.isTV),
          ...jumpParams,
          limit: PAGE_SIZE,
          startIndex: pageParam,
          enableImageTypes: ["Primary", "Backdrop", "Banner", "Thumb"],
          imageTypeLimit: 1,
          fields: ["PrimaryImageAspectRatio", "SortName"],
        },
        // The language filters are part of the filter bar: off the items tab
        // they apply as little as its genres do.
        hasFilterBar ? libraryLanguageOptions(libraryFilter) : undefined,
      );

      return response.data || null;
    },
    [api, library, libraryFilter, activeTab, hasFilterBar, jumpParams],
  );

  const itemsQueryKey = [
    "library-items",
    libraryId,
    activeTab,
    ...filterKey,
    jumpParams,
    // Which sort key goes to the server can depend on its version.
    serverVersion,
  ];
  const pagination = useInfiniteQuery({
    queryKey: itemsQueryKey,
    queryFn: fetchItems,
    // A jump moves within the list already on screen, so that list stays up
    // until the new page lands. Falling back to the loader would unmount the
    // page, and on TV take the focus off the letter that was just pressed.
    placeholderData: jumpLetter ? keepPreviousData : undefined,
    getNextPageParam: (_lastPage, pages) => nextStartIndex(pages),
    initialPageParam: 0,
    enabled: !!api && !!user?.Id && !!library && !!libraryFilter,
  });
  const { data, fetchNextPage, hasNextPage, isLoading } = pagination;

  // A list of this library on its way for the first time. With a letter
  // chosen and a list still on screen that is a jump landing, and the list
  // being left is dimmed until then. A tab loading for the first time is not:
  // it has no list to dim, only its loader. The tab counts share the key
  // prefix and are no list at all.
  const isFirstFetch =
    useIsFetching({
      queryKey: ["library-items", libraryId],
      predicate: (query) =>
        query.state.data === undefined &&
        !isLibraryTabCountQueryKey(query.queryKey),
    }) > 0;
  const isJumpLanding = jumpLetter !== null && isFirstFetch;

  const rawFlatData = useMemo(() => {
    return (
      (data?.pages.flatMap((p) => p?.Items).filter(Boolean) as BaseItemDto[]) ||
      []
    );
  }, [data]);

  const shouldGroupAllTab =
    activeTab === "items" && library?.Type !== "Playlist";

  const flatData = useMemo(
    () => (shouldGroupAllTab ? groupLibraryItems(rawFlatData) : rawFlatData),
    [rawFlatData, shouldGroupAllTab],
  );

  const totalCount = useMemo(() => {
    const serverTotal = data?.pages[0]?.TotalRecordCount;
    if (serverTotal == null) return undefined;
    if (!shouldGroupAllTab) return serverTotal;
    const collapsedCount = rawFlatData.length - flatData.length;
    return collapsedCount > 0
      ? Math.max(flatData.length, serverTotal - collapsedCount)
      : serverTotal;
  }, [data, flatData.length, rawFlatData.length, shouldGroupAllTab]);

  const generalFilters = useFilterOptions();
  // The two language filters, described once for the mobile sheet and the TV
  // buttons. Empty when the filters are not offered.
  const languageFilterEntries = useMemo(
    () =>
      languageFilters.enabled
        ? [
            {
              key: "audioLanguageFilter",
              title: t("library.filters.audio_languages"),
              options: withSelectedLanguages(
                languageFilters.audio,
                selectedAudioLanguages,
              ),
              selected: selectedAudioLanguages,
              set: setAudioLanguages,
            },
            {
              key: "subtitleLanguageFilter",
              title: t("library.filters.subtitle_languages"),
              options: withSelectedLanguages(
                languageFilters.subtitle,
                selectedSubtitleLanguages,
              ),
              selected: selectedSubtitleLanguages,
              set: setSubtitleLanguages,
            },
          ]
        : [],
    [
      languageFilters.enabled,
      languageFilters.audio,
      languageFilters.subtitle,
      selectedAudioLanguages,
      setAudioLanguages,
      selectedSubtitleLanguages,
      setSubtitleLanguages,
      t,
    ],
  );

  // Play All and Shuffle. Covered by hooks/useLibraryPlayQueue.test.tsx.
  const { playAll, shuffle, isStarting } = useLibraryPlayQueue(libraryFilter);
  // The queue is the items tab's list: a collections or playlists tab lists
  // containers, which no player opens one after another.
  const canQueue =
    hasFilterBar && !!library && isQueueableLibrary(library.CollectionType);
  const isEmpty = flatData.length === 0;
  // The header has one right-hand slot, so everything that goes there is set
  // in one place. A show library gets Upcoming and is never queueable, so the
  // two do not compete. TV has no header: its buttons sit by the filter bar.
  useEffect(() => {
    if (Platform.isTV) return;
    navigation.setOptions({
      headerRight: showUpcoming
        ? () => (
            <HeaderButton variant='text' onPress={openUpcoming}>
              <Text>{t("upcoming.title")}</Text>
            </HeaderButton>
          )
        : canQueue
          ? () => (
              <LibraryPlayButtons
                onPlayAll={playAll}
                onShuffle={shuffle}
                disabled={isEmpty || isStarting}
              />
            )
          : undefined,
    });
  }, [
    navigation,
    showUpcoming,
    openUpcoming,
    t,
    canQueue,
    playAll,
    shuffle,
    isEmpty,
    isStarting,
  ]);

  const posterOpacity = isJumpLanding ? OUTGOING_LIST_OPACITY : 1;
  if (Platform.isTV) {
    return (
      <TVLibraryContent
        libraryId={libraryId}
        library={library}
        fromSeeAll={fromSeeAll}
        ready={!isLibraryLoading && !!ownFilters}
        flatData={flatData}
        totalCount={totalCount}
        serverVersion={serverVersion}
        pagination={pagination}
        resultKey={JSON.stringify([...itemsQueryKey, jump?.serial ?? 0])}
        filters={{
          genres: [selectedGenres, setGenres],
          years: [selectedYears, setYears],
          tags: [selectedTags, setTags],
          officialRatings: [selectedOfficialRatings, setOfficialRatings],
          languages: languageFilterEntries,
          sortBy: [sortBy, setSortBy],
          sortOrder: [sortOrder, setSortOrder],
          filterBy: [filterBy, setFilter],
          options: generalFilters,
        }}
        queue={canQueue ? { playAll, shuffle } : undefined}
        openUpcoming={showUpcoming ? openUpcoming : undefined}
        jumpLetter={jumpLetter}
        jumpTo={canJumpToLetter ? jumpTo : undefined}
        posterOpacity={posterOpacity}
      />
    );
  }

  if (isLibraryLoading || !ownFilters || !library)
    return (
      <View className='w-full h-full flex items-center justify-center'>
        <Loader />
      </View>
    );

  return (
    <HillsLibraryView
      libraryId={libraryId}
      library={library}
      flatData={flatData}
      totalCount={totalCount}
      isLoading={isLoading}
      hasNextPage={hasNextPage}
      fetchNextPage={fetchNextPage}
      listKey={`${filterSignature}|${jump?.serial ?? 0}`}
      posterOpacity={posterOpacity}
      sortBy={sortBy[0] ?? SortByOption.SortName}
      sortOrder={sortOrder[0] ?? SortOrderOption.Ascending}
      sortOptions={sortOptions}
      filterBy={filterBy}
      playStateOptions={generalFilters}
      selectedGenres={selectedGenres}
      selectedYears={selectedYears}
      selectedTags={selectedTags}
      selectedOfficialRatings={selectedOfficialRatings}
      selectedAudioLanguages={selectedAudioLanguages}
      selectedSubtitleLanguages={selectedSubtitleLanguages}
      languageFilterEntries={languageFilterEntries}
      setSortBy={setSortBy}
      setSortOrder={setSortOrder}
      setFilter={setFilter}
      setGenres={setGenres}
      setYears={setYears}
      setTags={setTags}
      setOfficialRatings={setOfficialRatings}
      setAudioLanguages={setAudioLanguages}
      setSubtitleLanguages={setSubtitleLanguages}
      canQueue={canQueue}
      onShuffleQueue={shuffle}
      isShuffleStarting={isStarting}
      canJumpToLetter={canJumpToLetter}
      jumpLetter={jumpLetter}
      onJumpToLetter={jumpTo}
      serverVersion={serverVersion}
    />
  );
};

/** What the route shows for a link that does not name a library. */
const LibraryNotFound = () => {
  const { t } = useTranslation();
  return (
    <View className='w-full h-full flex items-center justify-center px-8'>
      {Platform.isTV ? (
        <TVLibraryNotFound />
      ) : (
        <Text className='font-bold text-xl text-neutral-500 text-center'>
          {t("not_found.title")}
        </Text>
      )}
    </View>
  );
};

/**
 * The route answers any one-word link, so its id is checked before anything is
 * asked of the server: the music notification's link on Android reached it as
 * the library "notification.click" (Sentry REACT-NATIVE-EM and EN). Covered by
 * components/library/libraryPage.test.tsx.
 */
const Page = () => {
  const { libraryId } = useLocalSearchParams<{
    libraryId?: string | string[];
  }>();
  const isLibraryId = isJellyfinId(libraryId);
  // The link is the user's or another app's, so the log gets its shape only.
  const refusedShape = isLibraryId ? null : describeValueShape(libraryId);

  useEffect(() => {
    if (!refusedShape) return;
    writeToLog(
      "WARN",
      `Did not open a library: its libraryId (${refusedShape}) is not a Jellyfin id`,
    );
  }, [refusedShape]);

  if (!isLibraryId) return <LibraryNotFound />;
  return <LibraryPage />;
};

export default React.memo(Page);
