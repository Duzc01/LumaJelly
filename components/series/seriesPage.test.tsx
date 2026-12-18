// Spec for app/(auth)/series/[id].tsx.
// It lives here rather than next to the page because Expo Router turns every
// file under app/ into a route. Whether the page draws is under test: the
// sections it holds are stubbed, and useSeriesQueries has its own spec.
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { getDefaultStore } from "jotai";
import { apiAtom } from "@/providers/JellyfinProvider";
import type { makeApi } from "@/test-utils/jellyfinApi";
import { JotaiQueryWrapper } from "@/test-utils/queryWrapper";

const mockItem: { current: BaseItemDto | null } = { current: null };
const mockEpisodes: { current: BaseItemDto[] | undefined } = { current: [] };
const mockRenderedSources: (string | undefined)[] = [];
const mockPlayMedia = jest.fn();
const mockRouterPush = jest.fn();
let mockNativeChrome = false;
let capturedSeasonPickerProps: {
  selectedEpisodeId?: string | null;
  onSelectEpisode?: (episode: BaseItemDto) => void;
  onPlayEpisode?: (episode: BaseItemDto) => void;
} = {};

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "series-1" }),
  useNavigation: () => ({ setOptions: () => {} }),
}));
jest.mock(
  "@/providers/JellyfinProvider",
  () =>
    jest.requireActual("@/test-utils/jellyfinProvider").jellyfinProviderModule,
);
jest.mock("@/components/series/useSeriesQueries", () => ({
  useSeriesQueries: () => ({
    item: mockItem.current,
    allEpisodes: mockEpisodes.current,
    isLoading: mockEpisodes.current === undefined,
  }),
}));
jest.mock("@/hooks/useLeaveWhenGone", () => ({ useLeaveWhenGone: () => {} }));
jest.mock("@/hooks/usePlayMedia", () => ({
  usePlayMedia: () => mockPlayMedia,
}));
jest.mock("@/providers/DownloadProvider", () => ({
  useDownload: () => ({
    getDownloadedItemById: () => undefined,
  }),
}));
jest.mock("@/utils/atoms/settings", () => ({
  ...jest.requireActual("@/test-utils/settings").makeSettingsModule(),
  isNativeChromeActive: () => mockNativeChrome,
}));
jest.mock("@gorhom/bottom-sheet", () => ({
  BottomSheetModal: () => null,
  BottomSheetBackdrop: () => null,
  BottomSheetScrollView: () => null,
}));
jest.mock("@/hooks/useShuffleQueue", () => ({
  playableQueueItems: () => [],
  useShuffleQueue: () => ({ startShuffle: () => {} }),
}));
jest.mock("@/components/ParallaxPage", () => {
  const { View: MockView } = jest.requireActual("react-native");
  return {
    ParallaxScrollView: ({
      headerImage,
      children,
    }: {
      headerImage: React.ReactNode;
      children: React.ReactNode;
    }) => (
      <MockView>
        <MockView testID='header'>{headerImage}</MockView>
        {children}
      </MockView>
    ),
  };
});
jest.mock("@/components/series/SeriesHeader", () => {
  const { Text: MockText, View: MockView } = jest.requireActual("react-native");
  return {
    SeriesHeader: ({
      item,
      actionSlot,
      overviewOverride,
    }: {
      item: BaseItemDto;
      actionSlot?: React.ReactNode;
      overviewOverride?: string | null;
    }) => (
      <MockView>
        <MockText>{item.Name}</MockText>
        {actionSlot}
        {overviewOverride ? (
          <MockText testID='series-overview'>{overviewOverride}</MockText>
        ) : null}
      </MockView>
    ),
  };
});
jest.mock("@/components/PlayButton", () => {
  const { Text: MockText } = jest.requireActual("react-native");
  return {
    PlayButton: ({
      item,
      selectedOptions,
    }: {
      item: BaseItemDto;
      selectedOptions: { mediaSource?: { Id?: string | null } };
    }) => {
      mockRenderedSources.push(selectedOptions.mediaSource?.Id ?? undefined);
      return <MockText testID='active-episode-id'>{item.Id}</MockText>;
    },
  };
});
jest.mock("@/components/MediaSourceButton", () => ({
  MediaSourceButton: () => null,
}));
jest.mock("@/components/syncplay/SyncPlayQueueButton", () => ({
  SyncPlayQueueButton: () => null,
}));
jest.mock("@/hooks/useServerVersion", () => ({
  useServerVersion: () => "12.0.0",
}));
jest.mock("@/components/series/SeasonPicker", () => ({
  SeasonPicker: (props: typeof capturedSeasonPickerProps) => {
    capturedSeasonPickerProps = props;
    return null;
  },
  seasonIndexAtom: jest.requireActual("jotai").atom({}),
}));
jest.mock("@/components/item/ItemPeopleSections", () => ({
  ItemPeopleSections: () => null,
}));
jest.mock("@/components/item/ItemDetailExtras", () => ({
  ItemDetailExtras: () => null,
}));
jest.mock("@/hooks/useItemAmbientPalette", () => ({
  useItemAmbientPalette: () =>
    jest.requireActual("@/utils/ambientColor").DEFAULT_HOME_AMBIENT_PALETTE,
}));
jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ push: mockRouterPush }),
}));
jest.mock("@/components/SimilarItems", () => ({ SimilarItems: () => null }));
jest.mock("@/components/series/TVSeriesPage", () => ({
  TVSeriesPage: () => null,
}));
jest.mock("@/components/AddToFavorites", () => ({
  AddToFavorites: () => null,
}));
jest.mock("@/components/DownloadItem", () => ({ DownloadItems: () => null }));
jest.mock("@/components/syncplay/SyncPlayButton", () => ({
  SyncPlayButton: () => null,
}));
// A header button the page draws, never pressed here: its SyncPlay check loads the native player module.
jest.mock("@/components/cast/OutputButton", () => ({
  OutputButton: () => null,
}));

const renderPage = async (
  item: BaseItemDto,
  episodes: BaseItemDto[] | null = [],
) => {
  mockItem.current = item;
  mockEpisodes.current = episodes ?? undefined;
  mockRenderedSources.length = 0;
  capturedSeasonPickerProps = {};
  mockPlayMedia.mockReset();
  mockRouterPush.mockReset();
  const Page = require("@/app/(auth)/series/[id]").default;
  await render(<Page />, { wrapper: JotaiQueryWrapper });
  return Page;
};

describe("series page", () => {
  afterEach(() => {
    mockNativeChrome = false;
  });

  // getItemImageUrl answers null for a series without artwork, where the old
  // helper built an untagged URL; the page hid itself, episodes included.
  test("shows a series that has no artwork", async () => {
    await renderPage({ Id: "series-1", Name: "A Show", Type: "Series" });

    expect(await screen.findByText("A Show")).toBeTruthy();
    expect(screen.getByTestId("header")).toBeTruthy();
    expect(screen.queryByText("item_card.video")).toBeNull();
  });

  test("shows the media card with the header while episodes load, then fills it in place", async () => {
    const Page = await renderPage(
      { Id: "series-1", Name: "A Show", Type: "Series" },
      null,
    );
    expect(screen.getByText("A Show")).toBeOnTheScreen();
    expect(screen.getByText("item_card.video")).toBeOnTheScreen();
    expect(screen.getByText("item_card.audio")).toBeOnTheScreen();
    expect(screen.queryByTestId("active-episode-id")).toBeNull();

    mockEpisodes.current = [
      {
        Id: "ep-1",
        Type: "Episode",
        Name: "Pilot",
        MediaSources: [
          {
            Id: "source-1",
            Name: "Pilot.mkv",
            MediaStreams: [
              { Type: "Video", Codec: "hevc", Width: 3840, Height: 2160 },
            ],
          },
        ],
      },
    ];
    await screen.rerender(<Page />);
    expect(screen.getByText("Pilot.mkv")).toBeOnTheScreen();
    expect(screen.getByText("4K · HEVC")).toBeOnTheScreen();
    expect(screen.getByTestId("active-episode-id")).toHaveTextContent("ep-1");
  });

  test("draws a series' backdrop in the header", async () => {
    await renderPage({
      Id: "series-1",
      Name: "A Show",
      Type: "Series",
      BackdropImageTags: ["backdrop"],
    });

    await screen.findByText("A Show");
    expect(
      screen.getByTestId(/\/Items\/series-1\/Images\/Backdrop\?.*tag=backdrop/),
    ).toBeTruthy();
  });

  test("switches active episode in-place and plays directly without opening episode detail route", async () => {
    const ep1: BaseItemDto = {
      Id: "ep-1",
      Name: "Pilot",
      Type: "Episode",
      ParentIndexNumber: 1,
      IndexNumber: 1,
      Overview: "First episode summary",
      MediaSources: [{ Id: "source-1" }],
    };
    const ep2: BaseItemDto = {
      Id: "ep-2",
      Name: "Second",
      Type: "Episode",
      ParentIndexNumber: 1,
      IndexNumber: 2,
      Overview: "Second episode summary",
      MediaSources: [{ Id: "source-2" }],
      UserData: { Key: "ep-2", PlaybackPositionTicks: 600_000_000 },
    };
    await renderPage({ Id: "series-1", Name: "A Show", Type: "Series" }, [
      ep1,
      ep2,
    ]);

    // Defaults to the in-progress episode (ep-2)
    expect(screen.getByTestId("active-episode-id").props.children).toBe("ep-2");
    expect(screen.getByTestId("series-overview").props.children).toBe(
      "Second episode summary",
    );

    // Selecting ep-1 updates the page in-place with zero router navigation
    mockRenderedSources.length = 0;
    await act(async () => {
      capturedSeasonPickerProps.onSelectEpisode?.(ep1);
    });
    expect(mockRenderedSources[0]).toBe("source-1");
    expect(screen.getByTestId("active-episode-id").props.children).toBe("ep-1");
    expect(screen.getByTestId("series-overview").props.children).toBe(
      "First episode summary",
    );
    expect(mockRouterPush).not.toHaveBeenCalled();

    // Direct play triggers usePlayMedia immediately without pushing /items/page
    await act(async () => {
      capturedSeasonPickerProps.onPlayEpisode?.(ep2);
    });
    expect(mockPlayMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId: "ep-2",
        playbackPositionTicks: 600_000_000,
      }),
      { item: ep2 },
    );
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  test("prefetches the full active episode for the native player", async () => {
    mockNativeChrome = true;
    const api = getDefaultStore().get(apiAtom) as ReturnType<typeof makeApi>;
    api.mock.reset();
    api.mock.onGet(/\/Items\/ep-1\?/).reply(200, {
      Id: "ep-1",
      Type: "Episode",
      Name: "Pilot",
    });
    await renderPage({ Id: "series-1", Name: "A Show", Type: "Series" }, [
      { Id: "ep-1", Type: "Episode", Name: "Pilot" },
    ]);

    await waitFor(() => {
      expect(
        api.mock.history.get.some((request) =>
          /\/Items\/ep-1\?/.test(request.url ?? ""),
        ),
      ).toBe(true);
    });
  });
});
