// Spec for app/(auth)/(tabs)/(home,libraries,search,more,watching,tv-favorites,tv-watchlists)/series/[id].tsx.
// It lives here rather than next to the page because Expo Router turns every
// file under app/ into a route. Whether the page draws is under test: the
// sections it holds are stubbed, and useSeriesQueries has its own spec.
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { render, screen } from "@testing-library/react-native";
import { JotaiQueryWrapper } from "@/test-utils/queryWrapper";

const mockItem: { current: BaseItemDto | null } = { current: null };
const mockEpisodes: { current: BaseItemDto[] } = { current: [] };
const mockPlayMedia = jest.fn();
const mockRouterPush = jest.fn();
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
    isLoading: false,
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
  useSettings: () => ({ settings: {} }),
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
jest.mock("@/components/series/SeriesActiveEpisodePanel", () => {
  const { Text: MockText } = jest.requireActual("react-native");
  return {
    SeriesActiveEpisodePanel: ({ episode }: { episode: BaseItemDto }) => (
      <MockText testID='active-episode-id'>{episode.Id}</MockText>
    ),
  };
});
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

const renderPage = async (item: BaseItemDto, episodes: BaseItemDto[] = []) => {
  mockItem.current = item;
  mockEpisodes.current = episodes;
  capturedSeasonPickerProps = {};
  mockPlayMedia.mockReset();
  mockRouterPush.mockReset();
  const Page =
    require("@/app/(auth)/(tabs)/(home,libraries,search,more,watching,tv-favorites,tv-watchlists)/series/[id]").default;
  await render(<Page />, { wrapper: JotaiQueryWrapper });
};

describe("series page", () => {
  // getItemImageUrl answers null for a series without artwork, where the old
  // helper built an untagged URL; the page hid itself, episodes included.
  test("shows a series that has no artwork", async () => {
    await renderPage({ Id: "series-1", Name: "A Show", Type: "Series" });

    expect(await screen.findByText("A Show")).toBeTruthy();
    expect(screen.getByTestId("header")).toBeTruthy();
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
    const { act } = jest.requireActual("@testing-library/react-native");
    const ep1: BaseItemDto = {
      Id: "ep-1",
      Name: "Pilot",
      Type: "Episode",
      ParentIndexNumber: 1,
      IndexNumber: 1,
      Overview: "First episode summary",
    };
    const ep2: BaseItemDto = {
      Id: "ep-2",
      Name: "Second",
      Type: "Episode",
      ParentIndexNumber: 1,
      IndexNumber: 2,
      Overview: "Second episode summary",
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
    await act(async () => {
      capturedSeasonPickerProps.onSelectEpisode?.(ep1);
    });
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
});
