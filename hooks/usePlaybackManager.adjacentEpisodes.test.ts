import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { renderHook } from "@testing-library/react-native";
import { usePlaybackManager } from "./usePlaybackManager";

const mockGetEpisodes = jest.fn();
const mockUseQuery = jest.fn();
let mockUserId: string | undefined = "user-1";

jest.mock("@/providers/DownloadProvider", () => ({
  useDownload: () => ({
    getDownloadedItemById: () => undefined,
    updateDownloadedItem: jest.fn(),
    getDownloadedItems: () => [],
  }),
}));
jest.mock("./useNetworkStatus", () => ({
  useNetworkStatus: () => ({
    isConnected: true,
    serverConnected: true,
  }),
}));
jest.mock("@jellyfin/sdk/lib/utils/api", () => ({
  getSessionApi: () => ({ reportPlaybackProgress: jest.fn() }),
  getUserDataApi: () => ({
    markPlayedItem: jest.fn(),
    markUnplayedItem: jest.fn(),
  }),
  getShowApi: () => ({
    getEpisodes: mockGetEpisodes,
  }),
}));
jest.mock("@tanstack/react-query", () => ({
  useQuery: (options: unknown) => mockUseQuery(options),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock("@/providers/JellyfinProvider", () => ({
  apiAtom: "api",
  userAtom: "user",
}));
jest.mock("@/utils/atoms/shuffleQueue", () => ({
  shuffleQueueAtom: "shuffle",
}));
jest.mock("jotai", () => ({
  ...jest.requireActual("jotai"),
  useAtomValue: (atom: unknown) =>
    atom === "user"
      ? mockUserId
        ? { Id: mockUserId }
        : null
      : atom === "api"
        ? { basePath: "http://jellyfin.local" }
        : null,
}));

const episode = (
  id: string,
  extra: Partial<BaseItemDto> = {},
): BaseItemDto => ({
  Id: id,
  Name: id,
  Type: "Episode",
  SeriesId: "series-1",
  LocationType: "FileSystem",
  ...extra,
});

beforeEach(() => {
  mockUserId = "user-1";
  mockGetEpisodes.mockReset();
  mockUseQuery.mockReset();
});

describe("usePlaybackManager adjacent episodes", () => {
  it("passes userId and isMissing=false to getEpisodes and keys query by userId", async () => {
    let capturedOptions: {
      queryKey: unknown[];
      queryFn: () => Promise<BaseItemDto[] | null>;
    } | null = null;
    mockUseQuery.mockImplementation((options) => {
      capturedOptions = options;
      return { data: null };
    });
    mockGetEpisodes.mockResolvedValue({
      data: { Items: [episode("ep-1"), episode("ep-2")] },
    });

    await renderHook(() =>
      usePlaybackManager({ item: episode("ep-1"), isOffline: false }),
    );

    expect(capturedOptions).not.toBeNull();
    expect(capturedOptions!.queryKey).toContain("user-1");

    const items = await capturedOptions!.queryFn();
    expect(mockGetEpisodes).toHaveBeenCalledWith(
      expect.objectContaining({
        seriesId: "series-1",
        userId: "user-1",
        adjacentTo: "ep-1",
        isMissing: false,
        limit: 3,
      }),
    );
    expect(items?.map((entry) => entry.Id)).toEqual(["ep-1", "ep-2"]);
  });

  it("skips Virtual episodes when resolving previousItem and nextItem", async () => {
    mockUseQuery.mockReturnValue({
      data: [
        episode("ep-1"),
        episode("ep-2-missing", { LocationType: "Virtual" }),
        episode("ep-3"),
        episode("ep-4-missing", { LocationType: "Virtual" }),
        episode("ep-5"),
      ],
    });

    const { result } = await renderHook(() =>
      usePlaybackManager({ item: episode("ep-3"), isOffline: false }),
    );

    expect(result.current.previousItem?.Id).toBe("ep-1");
    expect(result.current.nextItem?.Id).toBe("ep-5");
  });
});
