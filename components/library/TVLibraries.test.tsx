import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { createStore, Provider as JotaiProvider } from "jotai";
import { Platform } from "react-native";
import { TVPadding } from "@/constants/TVSizes";
import { TVOS_TAB_BAR_TOP_INSET } from "@/constants/Values";
import { useMultiServerSessions } from "@/hooks/useMultiServerSessions";
import { apiAtom } from "@/providers/JellyfinProvider";
import { makeApi } from "@/test-utils/jellyfinApi";
import { UnderNativeTabs } from "@/test-utils/nativeTabs";
import { logAndCaptureError } from "@/utils/log";
import { buildServerSessionKey, type ServerSession } from "@/utils/multiServer";
import { scaleSize } from "@/utils/scaleSize";
import { TVLibraries } from "./TVLibraries";

let mockTopInset = 20;
const mockOpenServerItem = jest.fn();
const mockUseMultiServerSessions = jest.mocked(useMultiServerSessions);
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({
    top: mockTopInset,
    right: 0,
    bottom: 0,
    left: 0,
  }),
}));
jest.mock("@/providers/JellyfinProvider", () =>
  jest
    .requireActual("@/test-utils/jellyfinProvider")
    .makeJellyfinAtomsModule(null, { Id: "user-1" }),
);
jest.mock("@/utils/atoms/settings", () =>
  jest
    .requireActual("@/test-utils/settings")
    .makeSettingsModule({ hiddenLibraries: [] }),
);
jest.mock("@/hooks/useMultiServerSessions", () => ({
  useMultiServerSessions: jest.fn(),
}));
// The rows draw a backdrop only when a preview item has one.

const LIVE_TV = { Id: "livetv-1", Name: "Live TV", CollectionType: "livetv" };
const MOVIES = { Id: "movies-1", Name: "Movies", CollectionType: "movies" };
const ANIME = { Id: "anime-2", Name: "Anime", CollectionType: "tvshows" };

type Node = ReturnType<typeof screen.toJSON>;
const preferredFocusNodes = (node: Node | string): unknown[] => {
  if (!node || typeof node === "string") return [];
  if (Array.isArray(node)) return node.flatMap(preferredFocusNodes);
  const self = node.props?.hasTVPreferredFocus === true ? [node] : [];
  return [
    ...self,
    ...(node.children ?? []).flatMap((c) => preferredFocusNodes(c as Node)),
  ];
};

const renderLibraries = async (
  views: object[],
  channels: [number, object] = [200, { Items: [], TotalRecordCount: 42 }],
  extraServers: Array<{
    serverName: string;
    basePath: string;
    userId: string;
    views: object[];
    count?: number;
  }> = [],
) => {
  const api = makeApi();
  api.mock.onGet(/\/UserViews\?/).reply(200, { Items: views });
  api.mock.onGet(/\/LiveTv\/Channels\?/).reply(...channels);
  api.mock.onGet(/\/Items\?/).reply(200, { Items: [], TotalRecordCount: 12 });

  const currentServer: ServerSession = {
    key: buildServerSessionKey(api.basePath, "user-1"),
    serverUrl: api.basePath,
    serverName: "Home Jellyfin",
    userId: "user-1",
    username: "alice",
    api,
    isCurrent: true,
  };

  const remoteSessions: ServerSession[] = extraServers.map((extra) => {
    const remoteApi = makeApi();
    remoteApi.mock.onGet(/\/UserViews\?/).reply(200, { Items: extra.views });
    remoteApi.mock.onGet(/\/Items\?/).reply(200, {
      Items: [],
      TotalRecordCount: extra.count ?? 7,
    });
    return {
      key: buildServerSessionKey(extra.basePath, extra.userId),
      serverUrl: extra.basePath,
      serverName: extra.serverName,
      userId: extra.userId,
      username: "bob",
      api: remoteApi,
      isCurrent: false,
    };
  });

  const allServers = [currentServer, ...remoteSessions];
  mockUseMultiServerSessions.mockReturnValue({
    servers: allServers,
    savedServers: [],
    publicSavedServers: [],
    savedEntries: [],
    publicSavedEntries: [],
    currentSession: currentServer,
    hasMultipleServers: allServers.length > 1,
    isSwitchingServer: false,
    ensureCurrentAccountSaved: jest.fn(),
    openServerItem: mockOpenServerItem,
  });

  const store = createStore();
  store.set(apiAtom, api);
  const client = new QueryClient({
    defaultOptions: {
      queries: { gcTime: Number.POSITIVE_INFINITY, retry: false },
    },
  });
  await render(
    <QueryClientProvider client={client}>
      <JotaiProvider store={store}>
        <TVLibraries />
      </JotaiProvider>
    </QueryClientProvider>,
    { wrapper: UnderNativeTabs },
  );
  return { api, client, servers: allServers };
};

describe("TVLibraries", () => {
  afterEach(() => {
    mockTopInset = 20;
    mockOpenServerItem.mockReset();
    jest.restoreAllMocks();
  });

  test.each([20, scaleSize(TVOS_TAB_BAR_TOP_INSET)])(
    "places the Apple TV library list at the settled position with an inset of %i",
    async (topInset) => {
      jest.replaceProperty(Platform, "OS", "ios");
      jest.spyOn(Platform, "isTV", "get").mockReturnValue(true);
      mockTopInset = topInset;
      await renderLibraries([MOVIES]);
      await screen.findByText("12 library.item_types.movies");

      expect(screen.root).toHaveStyle({
        paddingTop:
          scaleSize(TVOS_TAB_BAR_TOP_INSET) + scaleSize(TVPadding.vertical),
      });
    },
  );

  // Channels are not children of the Live TV view: counting its items gives 0.
  test("counts the channels of the Live TV view", async () => {
    const { api } = await renderLibraries([LIVE_TV]);

    await waitFor(() =>
      expect(screen.getByText("42 live_tv.tabs.channels")).toBeTruthy(),
    );
    const urls = api.mock.history.get.map((request) => request.url ?? "");
    expect(urls.filter((url) => url.includes("/Items?"))).toEqual([]);
  });

  // The channel count is its own request: when it fails, the other rows keep
  // their counts, as they did when Live TV was counted with them.
  test("keeps the other counts when the channel count fails", async () => {
    await renderLibraries([LIVE_TV, MOVIES], [500, {}]);

    await waitFor(() =>
      expect(screen.getByText("12 library.item_types.movies")).toBeTruthy(),
    );
    expect(screen.getByText("Live TV")).toBeTruthy();
    expect(screen.queryByText(/live_tv\.tabs\.channels/)).toBeNull();
    expect(logAndCaptureError).toHaveBeenCalledWith(
      "Failed to count the Live TV channels",
      expect.anything(),
    );
  });

  // A tab root that sets hasTVPreferredFocus pulls the focus off the tvOS tab
  // bar the moment the tab first mounts, so swiping across the bar landed on
  // the first library. See docs/conventions/tv.md.
  test("leaves the initial focus on the tab bar", async () => {
    await renderLibraries([MOVIES, LIVE_TV]);

    await waitFor(() =>
      expect(screen.getByText("12 library.item_types.movies")).toBeTruthy(),
    );
    expect(preferredFocusNodes(screen.toJSON())).toHaveLength(0);
  });

  test("aggregates libraries from all connected servers, filters by server, and opens remote libraries", async () => {
    const { servers } = await renderLibraries([MOVIES], undefined, [
      {
        serverName: "NAS Server",
        basePath: "https://nas.example.com",
        userId: "user-2",
        views: [ANIME],
        count: 9,
      },
    ]);

    await waitFor(() => {
      expect(screen.getByText("Movies")).toBeTruthy();
      expect(screen.getByText("Anime")).toBeTruthy();
      expect(screen.getByText("9 library.item_types.series")).toBeTruthy();
    });

    expect(preferredFocusNodes(screen.toJSON())).toHaveLength(0);

    await fireEvent.press(screen.getByText("Anime"));
    expect(mockOpenServerItem).toHaveBeenCalledWith(
      ANIME,
      servers[1],
      "(libraries)",
    );

    await fireEvent.press(
      screen.getByTestId(`tv-library-server-filter-${servers[1].key}`),
    );
    expect(screen.getByText("Anime")).toBeTruthy();
    expect(screen.queryByText("Movies")).toBeNull();

    await fireEvent.press(screen.getByTestId("tv-library-server-filter-all"));
    expect(screen.getByText("Movies")).toBeTruthy();
    expect(screen.getByText("Anime")).toBeTruthy();
  });
});
