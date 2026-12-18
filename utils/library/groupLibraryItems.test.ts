import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { groupLibraryItems } from "./groupLibraryItems";

describe("groupLibraryItems", () => {
  test("returns the original array untouched when no seasons or episodes are present", () => {
    const items: BaseItemDto[] = [
      { Id: "movie-1", Type: "Movie", Name: "Inception" },
      { Id: "series-1", Type: "Series", Name: "Severance" },
      { Id: "video-1", Type: "Video", Name: "Short Clip" },
    ];

    expect(groupLibraryItems(items)).toBe(items);
  });

  test("hides seasons and episodes when their parent Series is present", () => {
    const series: BaseItemDto = {
      Id: "series-1",
      Type: "Series",
      Name: "Breaking Bad",
    };
    const season: BaseItemDto = {
      Id: "season-1",
      Type: "Season",
      Name: "Season 1",
      SeriesId: "series-1",
      SeriesName: "Breaking Bad",
      IndexNumber: 1,
    };
    const ep1: BaseItemDto = {
      Id: "ep-1",
      Type: "Episode",
      Name: "Pilot",
      SeriesId: "series-1",
      SeasonId: "season-1",
      ParentIndexNumber: 1,
      IndexNumber: 1,
    };
    const movie: BaseItemDto = {
      Id: "movie-1",
      Type: "Movie",
      Name: "El Camino",
    };

    expect(groupLibraryItems([series, season, ep1, movie])).toEqual([
      series,
      movie,
    ]);
  });

  test("keeps the Season entry and hides its episodes when no Series card is present", () => {
    const season1: BaseItemDto = {
      Id: "season-1",
      Type: "Season",
      Name: "Season 1",
      SeriesId: "series-1",
      SeriesName: "Three-Body",
      IndexNumber: 1,
    };
    const ep1: BaseItemDto = {
      Id: "ep-1",
      Type: "Episode",
      Name: "Episode 1",
      SeriesId: "series-1",
      SeasonId: "season-1",
      ParentIndexNumber: 1,
      IndexNumber: 1,
    };
    const ep2: BaseItemDto = {
      Id: "ep-2",
      Type: "Episode",
      Name: "Episode 2",
      SeriesId: "series-1",
      ParentId: "season-1",
      ParentIndexNumber: 1,
      IndexNumber: 2,
    };
    const epByIndex: BaseItemDto = {
      Id: "ep-3",
      Type: "Episode",
      Name: "Episode 3",
      SeriesId: "series-1",
      ParentIndexNumber: 1,
      IndexNumber: 3,
    };
    const movie: BaseItemDto = {
      Id: "movie-1",
      Type: "Movie",
      Name: "The Wandering Earth",
    };

    expect(groupLibraryItems([season1, ep1, ep2, epByIndex, movie])).toEqual([
      season1,
      movie,
    ]);
  });

  test("collapses multiple episodes of the same season into a single Season entry when no container is present", () => {
    const ep1: BaseItemDto = {
      Id: "ep-1",
      Type: "Episode",
      Name: "Episode 1",
      SeriesId: "series-1",
      SeriesName: "Frieren",
      SeasonId: "season-1",
      SeasonName: "Season 1",
      ParentIndexNumber: 1,
      IndexNumber: 1,
      ProductionYear: 2023,
      SeriesPrimaryImageTag: "series-tag",
      ParentPrimaryImageItemId: "season-1",
      ParentPrimaryImageTag: "season-tag",
      UserData: { Key: "ep-1", Played: true },
    };
    const ep2: BaseItemDto = {
      Id: "ep-2",
      Type: "Episode",
      Name: "Episode 2",
      SeriesId: "series-1",
      SeriesName: "Frieren",
      SeasonId: "season-1",
      SeasonName: "Season 1",
      ParentIndexNumber: 1,
      IndexNumber: 2,
      UserData: { Key: "ep-2", Played: false },
    };
    const movie: BaseItemDto = {
      Id: "movie-1",
      Type: "Movie",
      Name: "Standalone Film",
    };

    const grouped = groupLibraryItems([ep1, movie, ep2]);
    expect(grouped).toHaveLength(2);
    expect(grouped[0]).toMatchObject({
      Id: "season-1",
      Type: "Season",
      Name: "Season 1",
      SeriesId: "series-1",
      SeriesName: "Frieren",
      IndexNumber: 1,
      ProductionYear: 2023,
      ImageTags: { Primary: "season-tag" },
      SeriesPrimaryImageTag: "series-tag",
      UserData: { Played: false, UnplayedItemCount: 1 },
    });
    expect(grouped[1]).toBe(movie);
  });

  test("keeps standalone single episodes laid out flat", () => {
    const singleWithSeason: BaseItemDto = {
      Id: "ep-solo-1",
      Type: "Episode",
      Name: "OVA Special",
      SeriesId: "series-ova",
      SeasonId: "season-ova",
      ParentIndexNumber: 1,
      IndexNumber: 1,
    };
    const singleWithoutSeries: BaseItemDto = {
      Id: "ep-solo-2",
      Type: "Episode",
      Name: "Unlinked Clip",
    };
    const video: BaseItemDto = {
      Id: "video-1",
      Type: "Video",
      Name: "Home Clip",
    };

    expect(
      groupLibraryItems([singleWithSeason, singleWithoutSeries, video]),
    ).toEqual([singleWithSeason, singleWithoutSeries, video]);
  });
});
