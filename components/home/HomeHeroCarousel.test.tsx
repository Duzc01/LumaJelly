import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { onlineManager } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { getDefaultStore } from "jotai";
import { Dimensions } from "react-native";
import {
  HERO_DOTS_AREA,
  HERO_MAX_CARD_HEIGHT,
  HERO_POSTER_ASPECT_RATIO,
} from "@/constants/Hero";
import { apiAtom } from "@/providers/JellyfinProvider";
import { makeItems } from "@/test-utils/baseItems";
import type { makeApi } from "@/test-utils/jellyfinApi";
import { clearMmkv } from "@/test-utils/mmkv";
import { QueryWrapper } from "@/test-utils/queryWrapper";
import { HomeHeroCarousel } from "./HomeHeroCarousel";

const mockExtractImageColor = jest.fn();
jest.mock("@/utils/imageColors", () => ({
  extractImageColor: (...args: unknown[]) => mockExtractImageColor(...args),
}));

let mockHeroCarouselAvailable = true;

jest.mock("@/modules", () => {
  const { viewStub } = jest.requireActual("@/test-utils/viewStub");
  return {
    HeroCarouselView: viewStub("hero-carousel"),
    isHeroCarouselAvailable: () => mockHeroCarouselAvailable,
  };
});

jest.mock(
  "@/providers/JellyfinProvider",
  () =>
    jest.requireActual("@/test-utils/jellyfinProvider").jellyfinProviderModule,
);

jest.mock(
  "@/hooks/useAppRouter",
  () => jest.requireActual("@/test-utils/stubModules").appRouterModule,
);

let mockSettingsValue: Record<string, unknown> = {};

const setMockSettings = (overrides: Record<string, unknown> = {}) => {
  const { defaultValues } = jest.requireActual("@/utils/atoms/settings");
  mockSettingsValue = {
    ...defaultValues,
    showHeroCarousel: true,
    ...overrides,
  };
};

jest.mock("@/utils/atoms/settings", () => {
  const { defaultValues, TVTypographyScale } = jest.requireActual(
    "@/utils/atoms/settings",
  );
  mockSettingsValue = {
    ...defaultValues,
    showHeroCarousel: true,
  };
  return {
    TVTypographyScale,
    settingsAtom: jest.requireActual("jotai").atom(mockSettingsValue),
    effectiveSettingsAtom: jest.requireActual("jotai").atom(mockSettingsValue),
    useSettings: () => ({
      settings: mockSettingsValue,
      updateSettings: () => {},
      pluginSettings: undefined,
    }),
  };
});

const api = getDefaultStore().get(apiAtom) as ReturnType<typeof makeApi>;

const expectedCarouselHeight = () => {
  const windowWidth = Dimensions.get("window").width;
  const cardHeight = Math.round(
    Math.min(
      Math.max(windowWidth, 1) * HERO_POSTER_ASPECT_RATIO,
      HERO_MAX_CARD_HEIGHT,
    ),
  );
  return cardHeight + HERO_DOTS_AREA;
};

const makeSeries = (count: number): BaseItemDto[] =>
  Array.from({ length: count }, (_, index) => ({
    Id: `series-${index}`,
    Name: `Latest Series ${index}`,
    Type: "Series",
  }));

const stubServer = ({
  resume = makeItems(2, "Resume", "Movie"),
  nextUp = makeItems(2, "NextUp", "Episode"),
  latestMovies = makeItems(3, "LatestMovie", "Movie"),
  latestTv = makeSeries(3),
  gate,
}: {
  resume?: BaseItemDto[];
  nextUp?: BaseItemDto[];
  latestMovies?: BaseItemDto[];
  latestTv?: BaseItemDto[];
  gate?: Promise<void>;
} = {}) => {
  const replyWith =
    <T,>(body: T) =>
    async (): Promise<[number, T]> => {
      if (gate) await gate;
      return [200, body];
    };

  api.mock.reset();
  api.mock
    .onGet(/\/UserItems\/Resume/)
    .reply(replyWith({ Items: resume, TotalRecordCount: resume.length }));
  api.mock
    .onGet(/\/Shows\/NextUp/)
    .reply(replyWith({ Items: nextUp, TotalRecordCount: nextUp.length }));
  api.mock.onGet(/\/Items\/Latest/).reply(async (config) => {
    if (gate) await gate;
    return [
      200,
      config.url?.includes("includeItemTypes=Movie") ? latestMovies : latestTv,
    ];
  });
};

describe("HomeHeroCarousel", () => {
  beforeEach(() => {
    clearMmkv();
    mockExtractImageColor.mockReset().mockResolvedValue("#2B6CB0");
    mockHeroCarouselAvailable = true;
    onlineManager.setOnline(true);
    setMockSettings();
  });

  afterEach(() => {
    onlineManager.setOnline(true);
    api.mock.reset();
  });

  it("reserves the carousel height with empty items and filterSections while loading", async () => {
    let releaseRequests!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseRequests = resolve;
    });
    stubServer({ gate });

    await render(<HomeHeroCarousel />, { wrapper: QueryWrapper });

    const hero = screen.getByTestId("hero-carousel");
    expect(hero.props.items).toEqual([]);
    expect(hero.props.filterSections).toEqual([]);
    expect(hero.props.style).toMatchObject({
      height: expectedCarouselHeight(),
    });

    await act(async () => {
      releaseRequests();
    });
    await waitFor(() =>
      expect(
        screen.getByTestId("hero-carousel").props.items.length,
      ).toBeGreaterThan(0),
    );
  });

  it("passes resolved items and filterSections once populated", async () => {
    stubServer();

    await render(<HomeHeroCarousel />, { wrapper: QueryWrapper });

    await waitFor(() =>
      expect(
        screen.getByTestId("hero-carousel").props.items.length,
      ).toBeGreaterThan(0),
    );

    const hero = screen.getByTestId("hero-carousel");
    expect(hero.props.items.length).toBe(10);
    expect(hero.props.filterSections.length).toBeGreaterThan(0);
  });

  it("keeps filterSections while removing the last filter loads its replacement", async () => {
    setMockSettings({ hiddenHomeHeroSections: ["nextUp"] });
    stubServer();
    const { rerender } = await render(<HomeHeroCarousel />, {
      wrapper: QueryWrapper,
    });
    await waitFor(() =>
      expect(
        screen.getByTestId("hero-carousel").props.items.length,
      ).toBeGreaterThan(0),
    );

    let releaseRequests!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseRequests = resolve;
    });
    stubServer({ gate });
    setMockSettings();
    await rerender(<HomeHeroCarousel />);

    expect(
      screen.getByTestId("hero-carousel").props.filterSections.length,
    ).toBeGreaterThan(0);

    await act(async () => {
      releaseRequests();
    });
    await waitFor(() =>
      expect(
        screen.getByTestId("hero-carousel").props.items.length,
      ).toBeGreaterThan(0),
    );
  });

  it("keeps filterSections when the last filter is cleared before the first load ends", async () => {
    setMockSettings({ hiddenHomeHeroSections: ["nextUp"] });
    let releaseRequests!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseRequests = resolve;
    });
    stubServer({ gate });
    const { rerender } = await render(<HomeHeroCarousel />, {
      wrapper: QueryWrapper,
    });

    setMockSettings();
    await rerender(<HomeHeroCarousel />);

    expect(
      screen.getByTestId("hero-carousel").props.filterSections.length,
    ).toBeGreaterThan(0);

    await act(async () => {
      releaseRequests();
    });
    await waitFor(() =>
      expect(
        screen.getByTestId("hero-carousel").props.items.length,
      ).toBeGreaterThan(0),
    );
  });

  it("returns null when settled empty with no active filters", async () => {
    stubServer({
      resume: [],
      nextUp: [],
      latestMovies: [],
      latestTv: [],
    });

    await render(<HomeHeroCarousel />, { wrapper: QueryWrapper });

    await waitFor(() =>
      expect(screen.queryByTestId("hero-carousel")).toBeNull(),
    );
  });

  it("stays mounted with filterSections when settled empty with active filters", async () => {
    setMockSettings({ hiddenHomeHeroSections: ["nextUp"] });
    stubServer({
      resume: [],
      nextUp: [],
      latestMovies: [],
      latestTv: [],
    });

    await render(<HomeHeroCarousel />, { wrapper: QueryWrapper });

    await waitFor(() =>
      expect(
        screen.getByTestId("hero-carousel").props.filterSections.length,
      ).toBeGreaterThan(0),
    );
    expect(screen.getByTestId("hero-carousel").props.items).toEqual([]);
  });

  it("returns null when showHeroCarousel is false", async () => {
    setMockSettings({ showHeroCarousel: false });
    stubServer();

    await render(<HomeHeroCarousel />, { wrapper: QueryWrapper });

    expect(screen.queryByTestId("hero-carousel")).toBeNull();
  });

  it("returns null when the native hero carousel module is unavailable", async () => {
    mockHeroCarouselAvailable = false;
    stubServer();

    await render(<HomeHeroCarousel />, { wrapper: QueryWrapper });

    expect(screen.queryByTestId("hero-carousel")).toBeNull();
  });

  it("returns null when the query is paused offline with no cached data", async () => {
    onlineManager.setOnline(false);
    stubServer();

    const { unmount } = await render(<HomeHeroCarousel />, {
      wrapper: QueryWrapper,
    });

    expect(screen.queryByTestId("hero-carousel")).toBeNull();
    await unmount();
  });

  // Regression: unfolding a foldable phone (or resizing a tablet window) used
  // to bake live windowWidth into every slide's backdropUrl, invalidating
  // image caches and blinking the carousel back to its placeholder.
  it("updates carousel height on windowWidth change while keeping items and backdropUrl stable", async () => {
    const initialWindow = Dimensions.get("window");
    const movies = makeItems(2, "Movie", "Movie").map((item, index) => ({
      ...item,
      BackdropImageTags: [`backdrop-movie-${index}`],
    }));
    const episodes = makeItems(2, "Episode", "Episode").map((item, index) => ({
      ...item,
      ParentBackdropItemId: `series-parent-${index}`,
      ParentBackdropImageTags: [`parent-backdrop-${index}`],
    }));
    stubServer({
      resume: movies,
      nextUp: episodes,
      latestMovies: [],
      latestTv: [],
    });

    try {
      Dimensions.set({
        window: { ...initialWindow, width: 380 },
      });

      await render(<HomeHeroCarousel />, { wrapper: QueryWrapper });

      await waitFor(() =>
        expect(screen.getByTestId("hero-carousel").props.items.length).toBe(4),
      );

      const beforeHero = screen.getByTestId("hero-carousel");
      const beforeItems = beforeHero.props.items;
      const beforeHeight = beforeHero.props.style.height;
      const beforeUrls = beforeItems.map(
        (item: { backdropUrl: string | null }) => item.backdropUrl,
      );

      expect(beforeHeight).toBe(
        Math.round(
          Math.min(380 * HERO_POSTER_ASPECT_RATIO, HERO_MAX_CARD_HEIGHT),
        ) + HERO_DOTS_AREA,
      );
      expect(beforeUrls.every((url: string | null) => Boolean(url))).toBe(true);

      await act(async () => {
        Dimensions.set({
          window: { ...initialWindow, width: 800 },
        });
      });

      const afterHero = screen.getByTestId("hero-carousel");
      const afterItems = afterHero.props.items;
      const afterHeight = afterHero.props.style.height;
      const afterUrls = afterItems.map(
        (item: { backdropUrl: string | null }) => item.backdropUrl,
      );

      expect(afterHeight).toBe(HERO_MAX_CARD_HEIGHT + HERO_DOTS_AREA);
      expect(afterHeight).not.toBe(beforeHeight);
      expect(afterItems).toBe(beforeItems);
      expect(afterUrls).toEqual(beforeUrls);
    } finally {
      await act(async () => {
        Dimensions.set({ window: initialWindow });
      });
    }
  });

  it("requests a backdrop wide enough for a low-density tablet", async () => {
    const initialWindow = Dimensions.get("window");
    stubServer({
      resume: makeItems(1, "Movie", "Movie").map((item) => ({
        ...item,
        BackdropImageTags: ["backdrop"],
      })),
      nextUp: [],
      latestMovies: [],
      latestTv: [],
    });

    try {
      Dimensions.set({ window: { ...initialWindow, width: 1280, scale: 1 } });

      await render(<HomeHeroCarousel />, { wrapper: QueryWrapper });

      await waitFor(() =>
        expect(screen.getByTestId("hero-carousel").props.items.length).toBe(1),
      );

      const [{ backdropUrl }] = screen.getByTestId("hero-carousel").props.items;
      expect(new URL(backdropUrl).searchParams.get("fillWidth")).toBe("2000");
    } finally {
      await act(async () => {
        Dimensions.set({ window: initialWindow });
      });
    }
  });

  it("maps year, slash-joined genres (up to 3), and officialRating for the metadata row", async () => {
    stubServer({
      resume: [
        {
          Id: "movie-hills",
          Name: "Big Buck Bunny",
          Type: "Movie",
          ProductionYear: 2008,
          OfficialRating: "G",
          CommunityRating: 6.4,
          Genres: ["Animation", "Comedy", "Family", "Short"],
          Overview: "Follow a day of the life of Big Buck Bunny.",
          ImageTags: { Primary: "primary-tag" },
        },
      ],
      nextUp: [],
      latestMovies: [],
      latestTv: [],
    });

    await render(<HomeHeroCarousel />, { wrapper: QueryWrapper });

    await waitFor(() =>
      expect(screen.getByTestId("hero-carousel").props.items.length).toBe(1),
    );

    const [slide] = screen.getByTestId("hero-carousel").props.items;
    expect(slide.year).toBe("2008");
    expect(slide.genres).toBe("Animation/Comedy/Family");
    expect(slide.officialRating).toBe("G");
    expect(slide.communityRating).toBe(6.4);
    expect(slide.posterUrl).toBeTruthy();
  });

  it("extends hero height by topInset and forwards it to the native view", async () => {
    stubServer();

    await render(<HomeHeroCarousel topInset={96} />, { wrapper: QueryWrapper });

    await waitFor(() =>
      expect(
        screen.getByTestId("hero-carousel").props.items.length,
      ).toBeGreaterThan(0),
    );

    const hero = screen.getByTestId("hero-carousel");
    expect(hero.props.topInset).toBe(96);
    expect(hero.props.style).toMatchObject({
      height: expectedCarouselHeight() + 96,
    });
  });

  it("extracts active hero poster color and reports dynamic ambient palette", async () => {
    const onAmbientPaletteChange = jest.fn();
    stubServer({
      resume: [
        {
          Id: "hero-a",
          Name: "Ocean Film",
          Type: "Movie",
          ImageTags: { Primary: "tag-a" },
        },
        {
          Id: "hero-b",
          Name: "Desert Film",
          Type: "Movie",
          ImageTags: { Primary: "tag-b" },
        },
      ],
      nextUp: [],
      latestMovies: [],
      latestTv: [],
    });

    mockExtractImageColor
      .mockResolvedValueOnce("#2B6CB0")
      .mockResolvedValueOnce("#C53030");

    await render(
      <HomeHeroCarousel
        backgroundColor='#182436'
        onAmbientPaletteChange={onAmbientPaletteChange}
      />,
      { wrapper: QueryWrapper },
    );

    await waitFor(() =>
      expect(screen.getByTestId("hero-carousel").props.items.length).toBe(2),
    );

    expect(screen.getByTestId("hero-carousel").props.backgroundColor).toBe(
      "#182436",
    );
    await waitFor(() =>
      expect(onAmbientPaletteChange).toHaveBeenCalledWith(
        expect.objectContaining({ isDynamic: true }),
      ),
    );
    const firstPalette =
      onAmbientPaletteChange.mock.calls[
        onAmbientPaletteChange.mock.calls.length - 1
      ][0];

    await act(async () => {
      screen.getByTestId("hero-carousel").props.onActiveItemChange({
        nativeEvent: { id: "hero-b", index: 1 },
      });
    });

    await waitFor(() => {
      const latest =
        onAmbientPaletteChange.mock.calls[
          onAmbientPaletteChange.mock.calls.length - 1
        ][0];
      expect(latest.isDynamic).toBe(true);
      expect(latest.base).not.toBe(firstPalette.base);
    });
  });
});
