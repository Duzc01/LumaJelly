import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { buildExternalLinks, ItemDetailExtras } from "./ItemDetailExtras";
import { buildItemGalleryPhotos } from "./ItemGallerySection";

const mockPush = jest.fn();
let mockOffline = false;

jest.mock("@/hooks/useAppRouter", () => ({
  __esModule: true,
  default: () => ({ push: mockPush }),
}));

jest.mock("@/providers/JellyfinProvider", () => {
  const { atom } = jest.requireActual("jotai");
  return { apiAtom: atom({ basePath: "http://server" }) };
});

jest.mock("@/providers/OfflineModeProvider", () => ({
  useOfflineMode: () => mockOffline,
}));

const openUrlSpy = jest
  .spyOn(Linking, "openURL")
  .mockImplementation(() => Promise.resolve());

const sampleItem: BaseItemDto = {
  Id: "movie-1",
  Type: "Movie",
  Name: "Big Buck Bunny",
  BackdropImageTags: ["tag-bg-0", "tag-bg-1"],
  ImageTags: { Thumb: "tag-thumb" },
  Studios: [
    { Id: "studio-1", Name: "Blender Foundation" },
    { Id: "studio-1", Name: "Blender Foundation" },
  ],
  ExternalUrls: [{ Name: "IMDb", Url: "https://www.imdb.com/title/tt1254207" }],
  ProviderIds: {
    Imdb: "tt1254207",
    Tmdb: "10378",
  },
  Tags: ["animation", "short"],
  PremiereDate: "2008-04-09T00:00:00Z",
  DateCreated: "2025-05-01T12:00:00Z",
  ProductionLocations: ["Netherlands"],
  Path: "/media/movies/BigBuckBunny.mkv",
  MediaSources: [
    {
      Name: "bbb_sunflower_1080p",
      Container: "mkv",
      Size: 356_000_000,
      Bitrate: 4_300_000,
      MediaStreams: [
        {
          Type: "Video",
          Width: 1920,
          Height: 1080,
          Codec: "h264",
          VideoRange: "SDR",
        },
        {
          Type: "Audio",
          Language: "eng",
          Codec: "aac",
          ChannelLayout: "stereo",
        },
        {
          Type: "Subtitle",
          Language: "chi",
        },
      ],
    },
  ],
};

describe("ItemDetailExtras", () => {
  beforeEach(() => {
    mockOffline = false;
    mockPush.mockClear();
    openUrlSpy.mockClear();
  });

  test("builds gallery photos from backdrops and thumb images", () => {
    const photos = buildItemGalleryPhotos(
      { basePath: "http://server" } as never,
      sampleItem,
    );
    expect(photos).toHaveLength(3);
    expect(photos[0]?.thumbUrl).toContain("/Items/movie-1/Images/Backdrop");
    expect(photos[1]?.thumbUrl).toContain("imageIndex=1");
    expect(photos[2]?.thumbUrl).toContain("/Items/movie-1/Images/Thumb");
  });

  test("deduplicates external links and appends missing provider links", () => {
    const links = buildExternalLinks(sampleItem);
    expect(links.map((entry) => entry.name)).toEqual(["IMDb", "TMDB"]);
    expect(links[1]?.url).toBe("https://www.themoviedb.org/movie/10378");
  });

  test("renders gallery, studios, external links, tags, and media info sections", async () => {
    await render(<ItemDetailExtras item={sampleItem} />);

    expect(screen.getByTestId("item-gallery-section")).toBeTruthy();
    expect(screen.getByTestId("item-studios-section")).toBeTruthy();
    expect(screen.getByTestId("item-external-links-section")).toBeTruthy();
    expect(screen.getByTestId("item-tags-section")).toBeTruthy();
    expect(screen.getByTestId("item-media-info-section")).toBeTruthy();
    expect(screen.getByText("1920 × 1080")).toBeTruthy();
    expect(screen.getByText("2008/04/09")).toBeTruthy();
    expect(screen.getByText("Netherlands")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("item-studio-studio-1"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/studios/[studioId]",
      params: { studioId: "studio-1" },
    });

    await fireEvent.press(screen.getByTestId("item-external-link-TMDB"));
    expect(openUrlSpy).toHaveBeenCalledWith(
      "https://www.themoviedb.org/movie/10378",
    );
  });

  test("omits empty sections cleanly", async () => {
    await render(<ItemDetailExtras item={{ Id: "empty-1", Name: "Empty" }} />);

    expect(screen.queryByTestId("item-gallery-section")).toBeNull();
    expect(screen.queryByTestId("item-studios-section")).toBeNull();
    expect(screen.queryByTestId("item-external-links-section")).toBeNull();
    expect(screen.queryByTestId("item-tags-section")).toBeNull();
    expect(screen.queryByTestId("item-media-info-section")).toBeNull();
  });
});
