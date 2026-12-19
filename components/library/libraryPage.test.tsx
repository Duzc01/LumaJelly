// Spec for app/(auth)/[libraryId].tsx. It lives here rather
// than next to the page because Expo Router turns every file under app/ into a
// route. The TV list and toolbar render through the native component doubles.
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { createStore, Provider as JotaiProvider } from "jotai";
import type { ReactNode } from "react";
import { FlatList } from "react-native";
import { TVPadding } from "@/constants/TVSizes";
import { TVOS_TAB_BAR_TOP_INSET } from "@/constants/Values";
import { useTVItemActionModal } from "@/hooks/useTVItemActionModal";
import { useTVLibrarySheet } from "@/hooks/useTVLibrarySheet";
import { apiAtom } from "@/providers/JellyfinProvider";
import { makeApi } from "@/test-utils/jellyfinApi";
import { UnderNativeTabs } from "@/test-utils/nativeTabs";
import { stubReactNative } from "@/test-utils/reactNative";
import type { TVLibrarySheetState } from "@/utils/atoms/tvLibrarySheet";
import { writeToLog } from "@/utils/log";
import { scaleSize } from "@/utils/scaleSize";

let mockTopInset = 0;
let mockVersion: string | undefined;
const mockOpenSheet = jest.fn<void, [NonNullable<TVLibrarySheetState>]>();
const mockShowModal = jest.fn();
const mockHideModal = jest.fn();
const mockShuffle = jest.fn();
const mockPagerSetPage = jest.fn();
const mockUseCardGrid = jest.fn();
const mockPush = jest.fn();
let capturedOnPageSelected:
  | ((event: { nativeEvent: { position: number } }) => void)
  | undefined;

jest.mock("react-native-pager-view", () => {
  const { createElement, forwardRef, useImperativeHandle } = require("react");
  const { View } = require("react-native");
  const MockPagerView = forwardRef(
    (
      {
        children,
        onPageSelected,
        ...rest
      }: {
        children?: ReactNode;
        onPageSelected?: (event: { nativeEvent: { position: number } }) => void;
      },
      ref: unknown,
    ) => {
      capturedOnPageSelected = onPageSelected;
      useImperativeHandle(ref, () => ({
        setPage: mockPagerSetPage,
        setPageWithoutAnimation: mockPagerSetPage,
      }));
      return createElement(View, rest, children);
    },
  );
  return {
    __esModule: true,
    default: MockPagerView,
  };
});
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 1920, height: 1080, scale: 1, fontScale: 1 }),
}));
jest.mock("@/constants/TVPosterSizes", () => ({
  useScaledTVPosterSizes: () => ({ poster: 224 }),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({
    top: mockTopInset,
    right: 0,
    bottom: 0,
    left: 0,
  }),
}));

afterEach(() => {
  mockTopInset = 0;
  mockVersion = undefined;
  capturedOnPageSelected = undefined;
  mockUseCardGrid.mockClear();
  jest.restoreAllMocks();
});

jest.mock("@/providers/JellyfinProvider", () =>
  jest.requireActual("@/test-utils/realSessionAtoms"),
);

const mockParams: { current: Record<string, unknown> } = { current: {} };
const mockWriteToLog = jest.mocked(writeToLog);

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useLocalSearchParams: () => mockParams.current,
    useNavigation: () => ({
      setOptions: () => {},
      getState: () => ({ routes: [] }),
      reset: () => {},
    }),
    // Focused once, on mount.
    useFocusEffect: (effect: () => undefined | (() => void)) =>
      useEffect(() => effect(), [effect]),
  };
});
jest.mock("expo-router/react-navigation", () => ({
  useHeaderHeight: () => 0,
}));
jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ push: mockPush, replace: () => {}, back: () => {} }),
}));
// The settings read the session from utils/atoms/api and the page from the
// provider: one pair of atoms serves both, and the real api module would load
// react-native-device-info.
jest.mock("@/utils/atoms/api", () => {
  const { atom } = jest.requireActual("jotai");
  return { apiAtom: atom(null), userAtom: atom({ Id: "user-1" }) };
});
jest.mock("@/providers/GlobalModalProvider", () => ({
  useGlobalModal: () => ({
    showModal: mockShowModal,
    hideModal: mockHideModal,
  }),
}));
// The filter chips stay real, for what they ask for. Their sheet is handed to
// the modal, never rendered here.
jest.mock("@/components/filters/FilterSheetContent", () => ({
  FilterSheetContent: () => null,
}));
// The settings only read its table of bitrates. The component pulls in the
// bottom sheet, which needs the native worklets.
// The list renders its header, where the phone keeps the filter bar, and
// what it shows when empty.
jest.mock("@shopify/flash-list", () => ({
  FlashList: ({
    ListHeaderComponent,
    ListEmptyComponent,
  }: {
    ListHeaderComponent?: ReactNode;
    ListEmptyComponent?: ReactNode;
  }) => (
    <>
      {ListHeaderComponent}
      {ListEmptyComponent}
    </>
  ),
}));
jest.mock("@/hooks/useServerVersion", () => ({
  useServerVersion: () => mockVersion,
}));
jest.mock("@/hooks/useRefreshLibraryOnFocus", () => ({
  useRefreshLibraryOnFocus: () => {},
}));
jest.mock("@/hooks/useOrientation", () => ({
  useOrientation: () => ({ orientation: 1 }),
}));
jest.mock("@/hooks/useLibraryPlayQueue", () => ({
  useLibraryPlayQueue: () => ({
    playAll: () => {},
    shuffle: mockShuffle,
    isStarting: false,
  }),
}));
jest.mock("@/hooks/useTVItemActionModal", () => ({
  useTVItemActionModal: jest.fn(() => ({ showItemActions: () => {} })),
}));
jest.mock("@/hooks/useTVLibrarySheet", () => ({
  useTVLibrarySheet: jest.fn(() => ({ openSheet: mockOpenSheet })),
}));
jest.mock("@/components/cards/useCardGrid", () => ({
  useCardGrid: (options: unknown) => {
    mockUseCardGrid(options);
    return {
      data: [],
      renderItem: () => null,
      keyExtractor: () => "",
      rowGap: 0,
      actionSheet: null,
    };
  },
}));
jest.mock("@/components/common/TouchableItemRouter", () => ({
  getItemNavigation: (item: { Id: string }) => ({ params: { id: item.Id } }),
}));
jest.mock("@/components/common/HeaderButton", () => ({
  HeaderButton: () => null,
}));
jest.mock("@/components/filters/ResetFiltersButton", () => ({
  ResetFiltersButton: () => null,
}));
jest.mock("@/components/library/AlphabetRail", () => ({
  AlphabetRail: () => null,
}));
jest.mock("@/components/library/LibraryPlayButtons", () => ({
  LibraryPlayButtons: () => null,
}));
jest.mock("@/components/library/LibraryTabs", () => ({
  LibraryTabs: () => null,
}));
jest.mock("@/components/tv/TVButton", () => ({
  TVButton: jest.requireActual("react-native").Pressable,
}));
jest.mock("@/components/tv", () => ({ TVFocusablePoster: () => null }));
jest.mock("@/components/tv/TVPosterCard", () => {
  const { Text } = jest.requireActual("react-native");
  return {
    TVPosterCard: ({ item }: { item: { Name: string } }) => (
      <Text>{item.Name}</Text>
    ),
  };
});

const LIBRARY_ID = "f137a2dd21bbc1b99aa5c0f6bf02a805";

// What Jellyfin answered in Sentry REACT-NATIVE-EM and EN.
const VALIDATION_PROBLEM = {
  title: "One or more validation errors occurred.",
  status: 400,
  errors: { itemId: ["The value is not valid."] },
};

const libraryServer = (
  items: Record<string, unknown>[] = [],
  pageSize = 36,
  libraryOverride: Record<string, unknown> = {},
) => {
  const api = makeApi();
  api.mock.onGet(/\/Items\/Filters2?\?/).reply(200, { Genres: [], Years: [] });
  api.mock.onGet(new RegExp(`/Items/${LIBRARY_ID}\\?`)).reply(200, {
    Id: LIBRARY_ID,
    Name: "Films",
    Type: "CollectionFolder",
    CollectionType: "movies",
    ...libraryOverride,
  });
  api.mock.onGet(/\/Items\/[^/?]+\?/).reply(400, VALIDATION_PROBLEM);
  api.mock.onGet(/\/Items\?/).reply(({ url }) => {
    const params = new URL(url!).searchParams;
    const start = Number(params.get("startIndex"));
    const limit = Math.min(Number(params.get("limit")), pageSize);
    return [
      200,
      {
        Items: items.slice(start, start + limit),
        TotalRecordCount: items.length,
      },
    ];
  });
  return api;
};

const renderLibrary = async (
  libraryId: unknown,
  items: Record<string, unknown>[] = [],
  pageSize?: number,
  libraryOverride?: Record<string, unknown>,
) => {
  mockParams.current = { libraryId };
  const api = libraryServer(items, pageSize, libraryOverride);
  const errors: Error[] = [];
  // No retry, and nothing collected: either keeps Jest from exiting.
  const client = new QueryClient({
    queryCache: new QueryCache({ onError: (error) => errors.push(error) }),
    defaultOptions: {
      queries: { gcTime: Number.POSITIVE_INFINITY, retry: false },
    },
  });
  const store = createStore();
  store.set(apiAtom, api as never);
  // Required here so the platform each test sets is the one the page sees.
  const LibraryPage = require("@/app/(auth)/[libraryId]").default;
  await render(
    <QueryClientProvider client={client}>
      <JotaiProvider store={store}>
        <LibraryPage />
      </JotaiProvider>
    </QueryClientProvider>,
    { wrapper: UnderNativeTabs },
  );
  // Lets the queries started on mount, and the ones they unlock, settle.
  await act(async () => {});
  await act(async () => {});
  return {
    api,
    client,
    requested: api.mock.history.get.map((get) => get.url),
    errors,
  };
};

describe.each([
  ["phone", false],
  ["TV", true],
])("on a %s", (_platform, isTV) => {
  beforeEach(() => stubReactNative({ OS: "android", isTV }));

  // Sentry REACT-NATIVE-EM and EN: the music notification's link reached this
  // route as the library "notification.click", which was asked for as an item,
  // then as the parent of the filters.
  test("asks the server for nothing when the library id is not one", async () => {
    const { requested, errors } = await renderLibrary("notification.click");

    expect(requested).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("says the screen does not exist instead", async () => {
    await renderLibrary("notification.click");

    expect(screen.getByText("not_found.title")).toBeTruthy();
  });

  test("still asks for a library named by its id", async () => {
    const { requested, errors } = await renderLibrary(LIBRARY_ID);

    // The TV asks for its filters alongside the library, not after it.
    expect(requested).toContainEqual(
      expect.stringContaining(`/Items/${LIBRARY_ID}?`),
    );
    expect(errors).toEqual([]);
  });
});

test("logs what the refused id looked like, never the id itself", async () => {
  stubReactNative({ OS: "android" });
  await renderLibrary("notification.click");

  expect(mockWriteToLog).toHaveBeenCalledTimes(1);
  const [level, message] = mockWriteToLog.mock.calls[0];
  expect(level).toBe("WARN");
  expect(message).toContain("libraryId (string of length 18)");
  expect(message).not.toContain("notification.click");
});

// A param repeated in a url reaches the screen as an array.
test("asks for nothing when the library id arrives as a list", async () => {
  stubReactNative({ OS: "android" });
  const { requested } = await renderLibrary([LIBRARY_ID, LIBRARY_ID]);

  expect(requested).toEqual([]);
});

const libraryList = () => {
  const lists = screen.container.queryAll(
    (node) => node.type === "RCTScrollView" && !node.props.horizontal,
  );
  expect(lists).toHaveLength(1);
  return lists[0];
};

const shows = (total: number) =>
  Array.from({ length: total }, (_, index) => ({
    Id: `show-${index + 1}`,
    Name: `Show ${index + 1}`,
  }));

test("renders the phone filter header without mounting TV sheets", async () => {
  stubReactNative({ OS: "ios", isTV: false });
  await renderLibrary(LIBRARY_ID);
  expect(await screen.findByText("library.filters.genres")).toBeTruthy();
  expect(useTVLibrarySheet).not.toHaveBeenCalled();
  expect(useTVItemActionModal).not.toHaveBeenCalled();
});

test.each(["ios", "android"] as const)(
  "virtualizes rows below a scrolling toolbar on %s TV",
  async (OS) => {
    stubReactNative({ OS, isTV: true });
    await renderLibrary(LIBRARY_ID, shows(36));
    await screen.findByText("Show 1");
    const list = libraryList();
    expect(list.props.data).toHaveLength(6);
    expect(list.props.keyExtractor(list.props.data[0], 0)).toBe("show-1");
    expect(list.props.ListHeaderComponent).toBeTruthy();
    expect(within(list).getByText("Films")).toBeTruthy();
    expect(within(list).getByText("library.sort")).toBeTruthy();
    expect(list.props.removeClippedSubviews).toBe(false);
    expect(list).toHaveStyle({ height: 1080 });
    expect(list.props.contentContainerStyle).toMatchObject({
      paddingHorizontal: 60,
      paddingBottom: 60,
    });
    expect(screen.queryByText("Show 36")).toBeNull();
  },
);

test.each([20, scaleSize(TVOS_TAB_BAR_TOP_INSET)])(
  "places the Apple TV library grid at the settled position with an inset of %i",
  async (topInset) => {
    stubReactNative({ OS: "ios", isTV: true });
    mockTopInset = topInset;
    await renderLibrary(LIBRARY_ID);

    await waitFor(() =>
      expect(libraryList().props.contentContainerStyle?.paddingTop).toBe(
        scaleSize(TVOS_TAB_BAR_TOP_INSET) + scaleSize(TVPadding.vertical),
      ),
    );
  },
);

test("fits square playlists and posters exactly across an Apple TV row", async () => {
  stubReactNative({ OS: "ios", isTV: true });
  // Five 224pt posters, three 180pt playlists and seven 20pt gaps fill 1800pt.
  await renderLibrary(
    LIBRARY_ID,
    Array.from({ length: 9 }, (_, index) => ({
      Id: `show-${index + 1}`,
      Name: `Show ${index + 1}`,
      Type: index < 3 ? "Playlist" : "Movie",
    })),
  );

  const first = await screen.findByText("Show 4");
  const last = await screen.findByText("Show 9");
  expect(screen.getByText("Show 8").parent).toBe(first.parent);
  expect(first.parent).toHaveStyle({ justifyContent: "flex-start", gap: 20 });
  expect(last.parent).not.toBe(first.parent);
  expect(last.parent).toHaveStyle({ justifyContent: "flex-start", gap: 20 });
  expect(last.parent?.props.autoFocus).toBe(true);
  expect(last.parent).toHaveStyle({ width: "100%" });
});

const measureGrid = async () => {
  const scrollView = libraryList();
  await fireEvent(scrollView, "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 1920, height: 1080 } },
  });
  await fireEvent(scrollView, "contentSizeChange", 1920, 3000);
};

const scrollGrid = (y: number) =>
  fireEvent.scroll(libraryList(), {
    nativeEvent: {
      layoutMeasurement: { width: 1920, height: 1080 },
      contentOffset: { x: 0, y },
      contentSize: { width: 1920, height: 3000 },
    },
  });

test.each([37, 42, 43])(
  "keeps the Apple TV library poster mounted when appending to %i items",
  async (total) => {
    stubReactNative({ OS: "ios", isTV: true });
    const scrollToOffset = jest.spyOn(FlatList.prototype, "scrollToOffset");
    await renderLibrary(LIBRARY_ID, shows(total));
    await screen.findByText("Show 1");
    const toolbar = screen.getByText("Films");
    await measureGrid();
    const poster = await screen.findByText("Show 36");
    const row = poster.parent;
    expect(row?.props.autoFocus).toBe(false);
    expect(screen.queryByText("Show 37")).toBeNull();
    await scrollGrid(1500);

    const last = await screen.findByText(`Show ${total}`);
    expect(screen.getByText("Films")).toBe(toolbar);
    expect(screen.getByText("Show 36")).toBe(poster);
    expect(screen.getByText("Show 36").parent).toBe(row);
    expect(screen.getByText("Show 37").parent).toBe(row);
    expect(row?.props.autoFocus).toBe(total === 37);
    expect(last.parent?.props.autoFocus).toBe(total !== 42);
    expect(scrollToOffset).not.toHaveBeenCalled();
  },
);

test("retries a failed TV append when scrolling away and back", async () => {
  stubReactNative({ OS: "android", isTV: true });
  const { api, errors } = await renderLibrary(LIBRARY_ID, shows(37));
  await screen.findByText("Show 1");
  await measureGrid();
  const poster = await screen.findByText("Show 36");
  const starts: number[] = [];
  api.mock.onGet(/\/Items\?/).reply(({ url }) => {
    starts.push(Number(new URL(url!).searchParams.get("startIndex")));
    return starts.length === 1
      ? [503, {}]
      : [200, { Items: shows(37).slice(36), TotalRecordCount: 37 }];
  });
  await scrollGrid(1500);
  await waitFor(() => expect(errors).toHaveLength(1));
  expect(starts).toEqual([36]);
  await scrollGrid(0);
  await scrollGrid(1500);
  expect(await screen.findByText("Show 37")).toBeTruthy();
  expect(screen.getByText("Show 36")).toBe(poster);
  expect(starts).toEqual([36, 36]);
});

test("offers a retry when an unscrollable TV grid fails to fill", async () => {
  stubReactNative({ OS: "ios", isTV: true });
  const { api, errors } = await renderLibrary(LIBRARY_ID, shows(7), 3);
  await screen.findByText("Show 3");
  const starts: number[] = [];
  api.mock.onGet(/\/Items\?/).reply(({ url }) => {
    starts.push(Number(new URL(url!).searchParams.get("startIndex")));
    return starts.length === 1
      ? [503, {}]
      : [200, { Items: shows(7).slice(3), TotalRecordCount: 7 }];
  });

  await fireEvent(libraryList(), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 1920, height: 1080 } },
  });
  await fireEvent(libraryList(), "contentSizeChange", 1920, 620);
  const retry = await screen.findByText("home.retry");
  expect(errors).toHaveLength(1);
  expect(starts).toEqual([3]);
  await fireEvent.press(retry);
  expect(await screen.findByText("Show 7")).toBeTruthy();
  expect(starts).toEqual([3, 3]);
  expect(screen.queryByText("home.retry")).toBeNull();
});

test("continues paging after the end is reached during a background refresh", async () => {
  stubReactNative({ OS: "android", isTV: true });
  const { api, client } = await renderLibrary(LIBRARY_ID, shows(37));
  await screen.findByText("Show 1");
  await measureGrid();
  await screen.findByText("Show 36");
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const starts: number[] = [];
  api.mock.onGet(/\/Items\?/).reply(async ({ url }) => {
    const start = Number(new URL(url!).searchParams.get("startIndex"));
    starts.push(start);
    if (start === 0) await pending;
    return [
      200,
      { Items: shows(37).slice(start, start + 36), TotalRecordCount: 37 },
    ];
  });
  await act(() => {
    void client.invalidateQueries({ queryKey: ["library-items", LIBRARY_ID] });
  });
  await waitFor(() => expect(starts).toEqual([0]));
  await waitFor(() =>
    expect(libraryList().props.ListFooterComponent).toBeTruthy(),
  );
  await scrollGrid(1500);
  expect(starts).toEqual([0]);
  await act(() => release());
  expect(await screen.findByText("Show 37")).toBeTruthy();
  expect(starts).toEqual([0, 36]);
});

test("keeps the toolbar and dimmed posters while a letter jump lands", async () => {
  stubReactNative({ OS: "ios", isTV: true });
  const scrollToOffset = jest
    .spyOn(FlatList.prototype, "scrollToOffset")
    .mockImplementation(() => {});
  mockVersion = "10.11.3";
  const { api } = await renderLibrary(LIBRARY_ID, shows(2));
  const poster = await screen.findByText("Show 1");
  const letters = screen.getByText("library.letters");
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  api.mock.onGet(/\/Items\?/).reply(async () => {
    await pending;
    return [200, { Items: [{ Id: "m", Name: "Movie" }], TotalRecordCount: 1 }];
  });
  await fireEvent.press(letters);
  const sheet = mockOpenSheet.mock.calls[0][0];
  await act(async () => {
    sheet.groups[0].onSelect("M");
    sheet.onClose?.();
  });
  await waitFor(() => expect(poster.parent).toHaveStyle({ opacity: 0.4 }));
  expect(scrollToOffset).not.toHaveBeenCalled();
  expect(
    api.mock.history.get.some(({ url }) =>
      url?.includes("nameStartsWithOrGreater=M"),
    ),
  ).toBe(true);
  expect(libraryList().props.ListHeaderComponent.props.focusRequest).toEqual({
    key: "letters",
  });
  await act(async () => release());
  expect((await screen.findByText("Movie")).parent).toHaveStyle({ opacity: 1 });
  expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: false });
  expect(scrollToOffset).toHaveBeenCalledTimes(1);

  await fireEvent.press(letters);
  const repeat = mockOpenSheet.mock.lastCall?.[0];
  if (!repeat) throw new Error("Expected the letter sheet to open again");
  await act(async () => {
    repeat.groups[0].onSelect("M");
    repeat.onClose?.();
  });
  expect(scrollToOffset).toHaveBeenCalledTimes(2);
  expect(screen.getByText("library.letters")).toBe(letters);
});

test("keeps the selected TV tab mounted when its items replace the grid", async () => {
  stubReactNative({ OS: "android", isTV: true });
  const scrollToOffset = jest
    .spyOn(FlatList.prototype, "scrollToOffset")
    .mockImplementation(() => {});
  mockVersion = "12.0.0";
  const { api } = await renderLibrary(LIBRARY_ID, shows(2));
  const tab = await screen.findByTestId("tv-library-tab-collections");
  api.mock.onGet(/\/Items\?/).reply(200, {
    Items: [{ Id: "boxset-1", Type: "BoxSet", Name: "Sci-Fi Saga" }],
    TotalRecordCount: 1,
  });
  await fireEvent.press(tab);
  await screen.findByText("Sci-Fi Saga");
  expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: false });
  expect(screen.getByTestId("tv-library-tab-collections")).toBe(tab);
  expect(screen.queryByText("library.sort")).toBeNull();
});

test("renders all 7 Hills tabs on TV and supports genres and folders drill-down", async () => {
  stubReactNative({ OS: "android", isTV: true });
  const { api } = await renderLibrary(LIBRARY_ID, shows(2));
  api.mock.onGet(/\/Items\/Filters2?\?/).reply(200, {
    Genres: ["Action", "Drama"],
    Years: [2025],
    Tags: ["4K"],
  });

  expect(await screen.findByTestId("tv-library-tab-all")).toBeTruthy();
  expect(screen.getByTestId("tv-library-tab-continue")).toBeTruthy();
  expect(screen.getByTestId("tv-library-tab-favorites")).toBeTruthy();
  expect(screen.getByTestId("tv-library-tab-genres")).toBeTruthy();
  expect(screen.getByTestId("tv-library-tab-tags")).toBeTruthy();
  expect(screen.getByTestId("tv-library-tab-collections")).toBeTruthy();
  expect(screen.getByTestId("tv-library-tab-folders")).toBeTruthy();

  await fireEvent.press(screen.getByTestId("tv-library-tab-genres"));
  const actionCard = await screen.findByTestId("tv-taxonomy-genres-Action");
  await fireEvent.press(actionCard);
  await waitFor(() =>
    expect(
      api.mock.history.get.some(({ url }) => url?.includes("genres=Action")),
    ).toBe(true),
  );
  expect(await screen.findByTestId("tv-taxonomy-back-genres")).toBeTruthy();

  await fireEvent.press(screen.getByTestId("tv-library-tab-folders"));
  await waitFor(() =>
    expect(
      api.mock.history.get.some(({ url }) => url?.includes("recursive=false")),
    ).toBe(true),
  );
});

test.each(["folders", "favorites", "collections"] as const)(
  "shows only a single loader while TV %s tab is initially loading",
  async (tab) => {
    stubReactNative({ OS: "android", isTV: true });
    const { api } = await renderLibrary(LIBRARY_ID, shows(2));
    await screen.findByTestId(`tv-library-tab-${tab}`);

    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    api.mock.onGet(/\/Items\?/).reply(async () => {
      await pending;
      return [200, { Items: [], TotalRecordCount: 0 }];
    });

    await fireEvent.press(screen.getByTestId(`tv-library-tab-${tab}`));
    await waitFor(() => {
      expect(screen.getByTestId("tv-library-empty-loader")).toBeTruthy();
    });
    expect(screen.queryByTestId("tv-library-footer-loader")).toBeNull();
    expect(libraryList().props.ListFooterComponent).toBeUndefined();

    await act(() => release());
    await waitFor(() => {
      expect(screen.queryByTestId("tv-library-empty-loader")).toBeNull();
    });
    expect(screen.queryByTestId("tv-library-footer-loader")).toBeNull();
  },
);

// The TV tab bar centres its tabs and makes each one focusable, so from the end
// of a grid narrower than it Android's focus search reaches the outermost tab
// and a left or right press leaves the grid. The grid traps those directions,
// and leaves up and down free for the toolbar and the tab bar.
test("keeps left and right presses inside the TV grid", async () => {
  stubReactNative({ OS: "android", isTV: true });
  await renderLibrary(LIBRARY_ID, [
    { Id: "a", Name: "A" },
    { Id: "b", Name: "B" },
    { Id: "c", Name: "C" },
  ]);

  const first = await screen.findByText("A");
  expect(first.parent?.props.autoFocus).toBeFalsy();
  const grid = screen.root;
  expect(grid?.props).toEqual(
    expect.objectContaining({ trapFocusLeft: true, trapFocusRight: true }),
  );
  expect(grid?.props?.trapFocusUp).toBeFalsy();
  expect(grid?.props?.trapFocusDown).toBeFalsy();
});

test("renders Hills category tabs, toolbar, and item count on phone", async () => {
  stubReactNative({ OS: "ios", isTV: false });
  await renderLibrary(LIBRARY_ID, shows(3));

  expect(await screen.findByTestId("hills-library-tab-all")).toBeTruthy();
  expect(screen.getByTestId("hills-library-tab-continue")).toBeTruthy();
  expect(screen.getByTestId("hills-library-tab-favorites")).toBeTruthy();
  expect(screen.getByTestId("hills-library-tab-genres")).toBeTruthy();
  expect(screen.getByTestId("hills-library-tab-tags")).toBeTruthy();
  expect(screen.getByTestId("hills-library-tab-collections")).toBeTruthy();
  expect(screen.getByTestId("hills-library-tab-folders")).toBeTruthy();
  expect(screen.getByTestId("library-sort-order-btn")).toBeTruthy();
  expect(screen.getByTestId("library-sort-by-btn")).toBeTruthy();
  expect(screen.getByTestId("library-grid-density-btn")).toBeTruthy();
  expect(screen.getByTestId("library-filter-btn")).toBeTruthy();
  expect(screen.getByTestId("library-shuffle-btn")).toBeTruthy();
  expect(screen.getByTestId("library-item-count")).toBeTruthy();
});

test("switches Hills categories via tab tap and horizontal swipe with lazy fetching", async () => {
  stubReactNative({ OS: "ios", isTV: false });
  const { api } = await renderLibrary(LIBRARY_ID, shows(3));
  api.mock.onGet(/\/Items\/Filters2?\?/).reply(200, {
    Genres: ["Action", "Sci-Fi"],
    Years: [2025, 2024],
    Tags: ["4K"],
  });

  await screen.findByTestId("hills-library-tab-all");

  // Offscreen tabs are not requested until visited.
  expect(
    api.mock.history.get.some(({ url }) => url?.includes("IsFavorite")),
  ).toBe(false);

  // Swipe to Favorites (index 2).
  await act(async () => {
    capturedOnPageSelected?.({ nativeEvent: { position: 2 } });
  });
  await waitFor(() =>
    expect(
      api.mock.history.get.some(({ url }) => url?.includes("IsFavorite")),
    ).toBe(true),
  );
  expect(
    screen.getByTestId("hills-library-tab-favorites").props.accessibilityState,
  ).toEqual({ selected: true });

  // Tap Genres tab (index 3) and drill into "Action" in-place.
  await fireEvent.press(screen.getByTestId("hills-library-tab-genres"));
  expect(mockPagerSetPage).toHaveBeenCalledWith(3);
  const actionCard = await screen.findByTestId("hills-taxonomy-genres-Action");
  await fireEvent.press(actionCard);
  await waitFor(() =>
    expect(
      api.mock.history.get.some(({ url }) => url?.includes("genres=Action")),
    ).toBe(true),
  );
  expect(await screen.findByTestId("hills-taxonomy-back-genres")).toBeTruthy();

  // Swipe to Folders (index 6) and verify non-recursive browsing.
  await act(async () => {
    capturedOnPageSelected?.({ nativeEvent: { position: 6 } });
  });
  await waitFor(() =>
    expect(
      api.mock.history.get.some(({ url }) => url?.includes("recursive=false")),
    ).toBe(true),
  );
});

test("toggles sort order, opens unified filter sheet, and shuffles from Hills toolbar", async () => {
  stubReactNative({ OS: "ios", isTV: false });
  const { api } = await renderLibrary(LIBRARY_ID, shows(3));

  await fireEvent.press(await screen.findByTestId("library-sort-order-btn"));
  await waitFor(() =>
    expect(
      api.mock.history.get.some(({ url }) =>
        url?.includes("sortOrder=Descending"),
      ),
    ).toBe(true),
  );

  await fireEvent.press(screen.getByTestId("library-filter-btn"));
  expect(mockShowModal).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByTestId("library-shuffle-btn"));
  expect(mockShuffle).toHaveBeenCalledTimes(1);
});

test("mixed library All tab excludes nested episodes/seasons and collapses season+episode responses", async () => {
  stubReactNative({ OS: "ios", isTV: false });
  const mixedItems = [
    {
      Id: "season-1",
      Type: "Season",
      Name: "Season 1",
      SeriesId: "series-1",
      SeriesName: "Three-Body",
      IndexNumber: 1,
    },
    {
      Id: "ep-1",
      Type: "Episode",
      Name: "Episode 1",
      SeriesId: "series-1",
      SeasonId: "season-1",
      ParentIndexNumber: 1,
      IndexNumber: 1,
    },
    {
      Id: "ep-2",
      Type: "Episode",
      Name: "Episode 2",
      SeriesId: "series-1",
      SeasonId: "season-1",
      ParentIndexNumber: 1,
      IndexNumber: 2,
    },
    {
      Id: "movie-1",
      Type: "Movie",
      Name: "Standalone Movie",
    },
    {
      Id: "ep-solo",
      Type: "Episode",
      Name: "Standalone Special",
    },
  ];

  const { api } = await renderLibrary(LIBRARY_ID, mixedItems, 36, {
    Name: "Mixed Media",
    CollectionType: undefined,
  });

  await screen.findByTestId("hills-library-tab-all");
  await waitFor(() =>
    expect(
      api.mock.history.get.some(({ url }) => url?.includes("/Items?")),
    ).toBe(true),
  );
  const itemsRequest = api.mock.history.get.find(({ url }) =>
    url?.includes("/Items?"),
  );
  const params = new URL(itemsRequest!.url!).searchParams;
  expect(params.getAll("excludeItemTypes")).toEqual([
    "Episode",
    "Season",
    "Folder",
  ]);

  await waitFor(() => {
    const lastGridCall =
      mockUseCardGrid.mock.calls[mockUseCardGrid.mock.calls.length - 1]?.[0];
    expect(
      (lastGridCall?.items as Array<{ Id: string }> | undefined)?.map(
        (item) => item.Id,
      ),
    ).toEqual(["season-1", "movie-1", "ep-solo"]);
    expect(lastGridCall?.showParentTitle).toBe(true);
  });
});

const lastGrid = () => mockUseCardGrid.mock.calls.at(-1)?.[0];

test.each(["tvshows", undefined])(
  "continue in %s keeps only the last episode played and independent files",
  async (collectionType) => {
    stubReactNative({ OS: "android", isTV: false });
    const { api } = await renderLibrary(LIBRARY_ID, [], 36, {
      CollectionType: collectionType,
    });
    const episode = {
      Type: "Episode",
      SeriesId: "show",
      SeasonId: "season",
      SeriesName: "Show",
      UserData: { PlayedPercentage: 75, LastPlayedDate: "2026-12-01" },
    };
    const resumed = {
      ...episode,
      Id: "resume",
      IndexNumber: 1,
      UserData: { PlaybackPositionTicks: 25, LastPlayedDate: "2026-12-05" },
      RunTimeTicks: 100,
    };
    const items = [
      { Id: "season", Type: "Season", UserData: { PlayedPercentage: 42 } },
      { Id: "show", Type: "Series", UserData: { PlayedPercentage: 71 } },
      { ...episode, Id: "higher-number", IndexNumber: 9 },
      { ...episode, Id: "previous-season", SeasonId: "other-season" },
      {
        Id: "video",
        Type: "Video",
        UserData: { PlayedPercentage: 15, LastPlayedDate: "2026-12-03" },
      },
      resumed,
      { ...episode, Id: "next", UserData: { PlaybackPositionTicks: 0 } },
      {
        Id: "movie",
        Type: "Movie",
        UserData: { PlayedPercentage: 100, Played: true },
      },
    ];
    api.mock.onGet(/\/UserItems\/Resume\?/).reply(200, { Items: items });
    api.mock.onGet(/\/Shows\/NextUp\?/).reply(200, { Items: items });
    await fireEvent.press(
      await screen.findByTestId("hills-library-tab-continue"),
    );
    await waitFor(() =>
      expect(lastGrid()?.items).toEqual([
        { ...resumed, UserData: { ...resumed.UserData, PlayedPercentage: 25 } },
        items[4],
      ]),
    );
    const requests = api.mock.history.get.map(({ url }) => new URL(url!));
    expect(
      requests
        .find(({ pathname }) => pathname.endsWith("/Resume"))
        ?.searchParams.get("parentId"),
    ).toBe(LIBRARY_ID);
    expect(requests.some(({ pathname }) => pathname.endsWith("/NextUp"))).toBe(
      false,
    );
  },
);

test("folders use directory and file names, drilling through series and seasons without opening show details", async () => {
  stubReactNative({ OS: "android", isTV: false });
  const { api } = await renderLibrary(LIBRARY_ID, [], 36, {
    CollectionType: "tvshows",
  });
  const tree: Record<string, object[]> = {
    [LIBRARY_ID]: [
      {
        Id: "series",
        Type: "Series",
        IsFolder: true,
        Name: "Scraped title",
        Path: "/TV/Original Show/",
      },
    ],
    series: [
      {
        Id: "season",
        Type: "Season",
        SeriesId: "series",
        Name: "Season 1",
        Path: "/TV/Original Show/Disc A",
      },
    ],
    season: [
      {
        Id: "a",
        Type: "Episode",
        SeasonId: "season",
        SeriesId: "series",
        Name: "Pilot",
        Path: "/TV/Original Show/Disc A/01-02.mkv",
      },
      {
        Id: "b",
        Type: "Episode",
        SeasonId: "season",
        SeriesId: "series",
        Name: "Pilot",
        Path: "/TV/Original Show/Disc A/03.mkv",
      },
    ],
  };
  api.mock.onGet(/\/Items\?/).reply(({ url }) => {
    const params = new URL(url!).searchParams;
    const children = tree[params.get("parentId")!] ?? [];
    return [200, { Items: children, TotalRecordCount: children.length }];
  });
  await fireEvent.press(await screen.findByTestId("hills-library-tab-folders"));
  const openFirst = () =>
    act(async () => {
      lastGrid().onPressItem(lastGrid().items[0]);
    });
  const names = () =>
    lastGrid()?.items.map((item: { Name: string }) => item.Name);
  await waitFor(() => expect(names()).toEqual(["Original Show"]));
  await openFirst();
  await waitFor(() => expect(names()).toEqual(["Disc A"]));
  await openFirst();
  await waitFor(() => expect(names()).toEqual(["01-02.mkv", "03.mkv"]));
  expect(mockPush).not.toHaveBeenCalled();
  await openFirst();
  expect(mockPush).toHaveBeenCalledWith({ params: { id: "a" } });
  await fireEvent.press(screen.getByTestId("hills-folder-back-btn"));
  await waitFor(() => expect(names()).toEqual(["Disc A"]));
  const folderQueries = api.mock.history.get.filter(({ url }) =>
    url?.includes("recursive=false"),
  );
  expect(folderQueries.length).toBeGreaterThanOrEqual(3);
  for (const { url } of folderQueries) {
    const params = new URL(url!).searchParams;
    expect(params.getAll("fields")).toContain("Path");
    expect(params.get("collapseBoxSetItems")).toBe("false");
  }
});

test("folders show a loose file once even if a virtual season lists it as two episodes", async () => {
  stubReactNative({ OS: "ios", isTV: false });
  const { api } = await renderLibrary(LIBRARY_ID, [], 36, {
    CollectionType: undefined,
  });
  const tree: Record<string, object[]> = {
    [LIBRARY_ID]: [{ Id: "show", Type: "Series", Path: "Z:\\TV\\Loose\\" }],
    show: [
      {
        Id: "virtual",
        Type: "Season",
        LocationType: "Virtual",
        Name: "Season 1",
      },
    ],
    virtual: [
      { Id: "a", Type: "Episode", Path: "Z:\\TV\\Loose\\A+B.mp4" },
      { Id: "b", Type: "Episode", Path: "Z:\\TV\\Loose\\A+B.mp4" },
      { Id: "c", Type: "Episode", Path: "Z:\\TV\\Loose\\C.mp4" },
      { Id: "d", Type: "Episode", LocationType: "Virtual", Name: "Missing" },
    ],
  };
  api.mock.onGet(/\/Items\?/).reply(({ url }) => {
    const params = new URL(url!).searchParams;
    const children = tree[params.get("parentId")!] ?? [];
    return [200, { Items: children, TotalRecordCount: children.length }];
  });
  await fireEvent.press(await screen.findByTestId("hills-library-tab-folders"));
  await waitFor(() => expect(lastGrid()?.items[0]?.Name).toBe("Loose"));
  await act(async () => {
    lastGrid().onPressItem(lastGrid().items[0]);
  });
  await waitFor(() =>
    expect(
      lastGrid()?.items.map((item: { Name: string }) => item.Name),
    ).toEqual(["A+B.mp4", "C.mp4"]),
  );
});

test("folders drill into single-movie directories and nested subdirectories without extra server calls", async () => {
  stubReactNative({ OS: "android", isTV: false });
  const { api } = await renderLibrary(LIBRARY_ID, [], 36, {
    CollectionType: "movies",
  });
  const tree: Record<string, object[]> = {
    [LIBRARY_ID]: [
      {
        Id: "m1",
        Type: "Movie",
        Name: "Inception",
        Path: "/media/movies/Inception (2010)/Inception.mkv",
      },
      {
        Id: "m2",
        Type: "Movie",
        Name: "Dune",
        Path: "/media/movies/Dune (2021)/Dune.mkv",
      },
    ],
  };
  api.mock.onGet(/\/Items\?/).reply(({ url }) => {
    const params = new URL(url!).searchParams;
    const children = tree[params.get("parentId")!] ?? [];
    return [200, { Items: children, TotalRecordCount: children.length }];
  });

  await fireEvent.press(await screen.findByTestId("hills-library-tab-folders"));
  const names = () =>
    lastGrid()?.items.map((item: { Name: string }) => item.Name);
  await waitFor(() =>
    expect(names()).toEqual(["Inception (2010)", "Dune (2021)"]),
  );

  const requestCountBeforeDrill = api.mock.history.get.length;
  await act(async () => {
    lastGrid().onPressItem(lastGrid().items[0]);
  });
  await waitFor(() => expect(names()).toEqual(["Inception.mkv"]));
  expect(api.mock.history.get.length).toBe(requestCountBeforeDrill);
  expect(mockPush).not.toHaveBeenCalled();

  await act(async () => {
    lastGrid().onPressItem(lastGrid().items[0]);
  });
  expect(mockPush).toHaveBeenCalledWith({ params: { id: "m1" } });

  await fireEvent.press(screen.getByTestId("hills-folder-back-btn"));
  await waitFor(() =>
    expect(names()).toEqual(["Inception (2010)", "Dune (2021)"]),
  );
});
