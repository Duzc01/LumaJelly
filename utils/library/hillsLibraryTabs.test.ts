import { FilterByOption, SortByOption } from "@/utils/atoms/filters";
import {
  countActiveLibraryFilters,
  getFilterStateTranslationKey,
  getHillsLibraryTabs,
  getSortOptionTranslationKey,
  nextLibraryGridDensity,
  resolveLibraryGridColumns,
} from "./hillsLibraryTabs";

describe("hillsLibraryTabs", () => {
  test("exposes all 7 Hills primary categories in order for movies, shows, and mixed libraries", () => {
    const expected = [
      "all",
      "continue",
      "favorites",
      "genres",
      "tags",
      "collections",
      "folders",
    ];
    expect(getHillsLibraryTabs({ CollectionType: "movies" })).toEqual(expected);
    expect(getHillsLibraryTabs({ CollectionType: "tvshows" })).toEqual(
      expected,
    );
    expect(getHillsLibraryTabs({ CollectionType: undefined })).toEqual(
      expected,
    );
    expect(getHillsLibraryTabs(null)).toEqual(expected);
  });

  test("omits redundant container tabs for boxsets and playlists", () => {
    expect(getHillsLibraryTabs({ CollectionType: "boxsets" })).toEqual([
      "all",
      "favorites",
    ]);
    expect(getHillsLibraryTabs({ CollectionType: "playlists" })).toEqual([
      "all",
      "favorites",
    ]);
  });

  test("omits continue watching and collections for home videos, music videos, and books", () => {
    expect(getHillsLibraryTabs({ CollectionType: "homevideos" })).toEqual([
      "all",
      "favorites",
      "genres",
      "tags",
      "folders",
    ]);
    expect(getHillsLibraryTabs({ CollectionType: "musicvideos" })).toEqual([
      "all",
      "favorites",
      "genres",
      "tags",
      "folders",
    ]);
    expect(getHillsLibraryTabs({ CollectionType: "books" })).toEqual([
      "all",
      "favorites",
      "genres",
      "tags",
      "folders",
    ]);
  });

  test("cycles grid density normal -> compact -> large -> normal", () => {
    expect(nextLibraryGridDensity("normal")).toBe("compact");
    expect(nextLibraryGridDensity("compact")).toBe("large");
    expect(nextLibraryGridDensity("large")).toBe("normal");
  });

  test("resolves phone grid columns as 3 (normal), 4 (compact), and 2 (large)", () => {
    expect(resolveLibraryGridColumns(390, "normal")).toBe(3);
    expect(resolveLibraryGridColumns(390, "compact")).toBe(4);
    expect(resolveLibraryGridColumns(390, "large")).toBe(2);
    // Very narrow screens never drop below 2 columns.
    expect(resolveLibraryGridColumns(280, "large")).toBe(2);
  });

  test("counts active filter selections across all categories", () => {
    expect(
      countActiveLibraryFilters({
        filterBy: [],
        genres: [],
        years: [],
        tags: [],
        officialRatings: [],
        audioLanguages: [],
        subtitleLanguages: [],
      }),
    ).toBe(0);

    expect(
      countActiveLibraryFilters({
        filterBy: [FilterByOption.IsUnplayed],
        genres: ["Action", "Sci-Fi"],
        years: ["2024"],
        tags: ["4K"],
        officialRatings: ["PG-13"],
        audioLanguages: ["eng"],
        subtitleLanguages: ["chi"],
      }),
    ).toBe(8);
  });

  test("maps sort and filter state keys to their translation namespaces", () => {
    expect(getSortOptionTranslationKey(SortByOption.DateCreated)).toBe(
      "library.sort_options.DateCreated",
    );
    expect(getFilterStateTranslationKey(FilterByOption.IsResumable)).toBe(
      "library.filter_states.IsResumable",
    );
  });
});
