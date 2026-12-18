import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { createStore, Provider as JotaiProvider } from "jotai";
import { useMultiServerSessions } from "@/hooks/useMultiServerSessions";
import { apiAtom } from "@/providers/JellyfinProvider";
import { makeApi } from "@/test-utils/jellyfinApi";
import { buildServerSessionKey, type ServerSession } from "@/utils/multiServer";
import { Libraries } from "./Libraries";

jest.mock("@/providers/JellyfinProvider", () =>
  jest
    .requireActual("@/test-utils/jellyfinProvider")
    .makeJellyfinAtomsModule(null, { Id: "user-1" }),
);
jest.mock("@/utils/atoms/settings", () =>
  jest.requireActual("@/test-utils/settings").makeSettingsModule({
    libraryOptions: {
      display: "list",
      imageStyle: "cover",
      showTitles: true,
      showStats: false,
    },
    hiddenLibraries: [],
  }),
);
jest.mock("@/hooks/useMultiServerSessions", () => ({
  useMultiServerSessions: jest.fn(),
}));
jest.mock("@/hooks/useSafeAreaInsets", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("@/hooks/useTransparentHeaderPadding", () => ({
  useAndroidHeaderPadding: () => 0,
}));
jest.mock("../common/TouchableItemRouter", () => ({
  TouchableItemRouter: ({ children }: { children: React.ReactNode }) =>
    children,
}));
jest.mock("@shopify/flash-list", () => {
  const { FlatList } = require("react-native");
  return { FlashList: FlatList };
});

const mockUseMultiServerSessions = jest.mocked(useMultiServerSessions);

const MOVIE_LIBRARY: BaseItemDto = {
  Id: "library-movies",
  Name: "Movies",
  CollectionType: "movies",
  ImageTags: { Primary: "primary-tag" },
};

const buildLiveServer = (api = makeApi()): ServerSession => ({
  key: buildServerSessionKey(api.basePath, "user-1"),
  serverUrl: api.basePath,
  serverName: "Home Jellyfin",
  userId: "user-1",
  username: "alice",
  api,
  isCurrent: true,
});

describe("Libraries persisted cache hydration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("renders without crashing when hydrating legacy JSON-persisted user-views entries", async () => {
    const api = makeApi();
    api.mock.onGet(/\/UserViews/).reply(200, {
      Items: [MOVIE_LIBRARY],
    });
    api.mock.onGet(/\/Items\/library-movies/).reply(200, MOVIE_LIBRARY);
    api.mock.onGet(/\/Items\?/).reply(200, { Items: [], TotalRecordCount: 8 });

    const liveServer = buildLiveServer(api);
    mockUseMultiServerSessions.mockReturnValue({
      servers: [liveServer],
      savedServers: [],
      publicSavedServers: [],
      savedEntries: [],
      publicSavedEntries: [],
      currentSession: liveServer,
      hasMultipleServers: false,
      isSwitchingServer: false,
      ensureCurrentAccountSaved: jest.fn(),
      openServerItem: jest.fn(),
    });

    const errors: Error[] = [];
    const client = new QueryClient({
      queryCache: new QueryCache({ onError: (error) => errors.push(error) }),
      defaultOptions: {
        queries: { gcTime: Number.POSITIVE_INFINITY, retry: false },
      },
    });

    // Simulate a legacy persisted cache restored from MMKV via JSON round-trip:
    // Api loses its prototype so `server.api.basePath` becomes undefined.
    const legacyPersistedData = JSON.parse(
      JSON.stringify([
        {
          item: MOVIE_LIBRARY,
          server: liveServer,
          compositeId: `${liveServer.key}::${MOVIE_LIBRARY.Id}`,
        },
      ]),
    );
    expect(legacyPersistedData[0].server.api.basePath).toBeUndefined();

    client.setQueryData(
      ["user-views", "user-1", liveServer.key],
      legacyPersistedData,
    );

    const store = createStore();
    store.set(apiAtom, api);

    await render(
      <QueryClientProvider client={client}>
        <JotaiProvider store={store}>
          <Libraries />
        </JotaiProvider>
      </QueryClientProvider>,
    );
    await act(async () => {});

    await waitFor(() => {
      expect(screen.getByText("Movies")).toBeTruthy();
    });
    expect(errors).toEqual([]);
  });

  test("persists only serializable serverKey without live Api instances in user-views cache", async () => {
    const api = makeApi();
    api.mock.onGet(/\/UserViews/).reply(200, {
      Items: [MOVIE_LIBRARY],
    });
    api.mock.onGet(/\/Items\/library-movies/).reply(200, MOVIE_LIBRARY);
    api.mock.onGet(/\/Items\?/).reply(200, { Items: [], TotalRecordCount: 8 });

    const liveServer = buildLiveServer(api);
    mockUseMultiServerSessions.mockReturnValue({
      servers: [liveServer],
      savedServers: [],
      publicSavedServers: [],
      savedEntries: [],
      publicSavedEntries: [],
      currentSession: liveServer,
      hasMultipleServers: false,
      isSwitchingServer: false,
      ensureCurrentAccountSaved: jest.fn(),
      openServerItem: jest.fn(),
    });

    const client = new QueryClient({
      defaultOptions: {
        queries: { gcTime: Number.POSITIVE_INFINITY, retry: false },
      },
    });
    const store = createStore();
    store.set(apiAtom, api);

    await render(
      <QueryClientProvider client={client}>
        <JotaiProvider store={store}>
          <Libraries />
        </JotaiProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Movies")).toBeTruthy();
    });

    const cached = client.getQueryData<Array<Record<string, unknown>>>([
      "user-views",
      "user-1",
      liveServer.key,
    ]);
    expect(cached).toEqual([
      {
        item: MOVIE_LIBRARY,
        serverKey: liveServer.key,
        compositeId: `${liveServer.key}::${MOVIE_LIBRARY.Id}`,
      },
    ]);
    expect(JSON.stringify(cached)).not.toContain("SECRET_TOKEN");
  });
});
