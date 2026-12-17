import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { posterGridColumns } from "@/components/cards/posterGridColumns";
import type {
  FilterByOption,
  LibraryGridDensity,
  SortByOption,
} from "@/utils/atoms/filters";

/**
 * Primary category tabs shown at the top of the mobile Hills-aligned library
 * detail page, matching Hills `ViewScreen` (All / Continue Watching /
 * Favorites / Genres / Tags / Collections / Folders).
 */
export type HillsLibraryTab =
  | "all"
  | "continue"
  | "favorites"
  | "genres"
  | "tags"
  | "collections"
  | "folders";

const FULL_HILLS_TABS: readonly HillsLibraryTab[] = [
  "all",
  "continue",
  "favorites",
  "genres",
  "tags",
  "collections",
  "folders",
];

const SIMPLE_HILLS_TABS: readonly HillsLibraryTab[] = ["all", "favorites"];

const MEDIA_WITHOUT_COLLECTIONS_TABS: readonly HillsLibraryTab[] = [
  "all",
  "favorites",
  "genres",
  "tags",
  "folders",
];

/**
 * Primary horizontal tabs offered for a library on phones and tablets.
 * Movies, TV shows, and mixed libraries expose all 7 Hills categories;
 * box sets and playlists keep a focused pair without redundant container tabs.
 */
export const getHillsLibraryTabs = (
  library: BaseItemDto | null | undefined,
): readonly HillsLibraryTab[] => {
  const collectionType = library?.CollectionType;
  if (collectionType === "boxsets" || collectionType === "playlists") {
    return SIMPLE_HILLS_TABS;
  }
  if (
    collectionType === "homevideos" ||
    collectionType === "musicvideos" ||
    collectionType === "books"
  ) {
    return MEDIA_WITHOUT_COLLECTIONS_TABS;
  }
  return FULL_HILLS_TABS;
};

/**
 * Cycles the mobile poster grid density on tap of the Hills toolbar grid icon:
 * normal (3 cols on phone) -> compact (4 cols) -> large (2 cols) -> normal.
 */
export const nextLibraryGridDensity = (
  current: LibraryGridDensity,
): LibraryGridDensity => {
  if (current === "normal") return "compact";
  if (current === "compact") return "large";
  return "normal";
};

/**
 * Resolves the column count for a mobile poster grid from window width and the
 * user's chosen density preset.
 */
export const resolveLibraryGridColumns = (
  windowWidth: number,
  density: LibraryGridDensity,
): number => {
  const base = posterGridColumns(windowWidth);
  if (density === "compact") return base + 1;
  if (density === "large") return Math.max(2, base - 1);
  return base;
};

/** Counts all active filter selections shown on the Hills funnel badge. */
export const countActiveLibraryFilters = ({
  filterBy,
  genres,
  years,
  tags,
  officialRatings,
  audioLanguages,
  subtitleLanguages,
}: {
  filterBy: FilterByOption[];
  genres: string[];
  years: string[];
  tags: string[];
  officialRatings: string[];
  audioLanguages: string[];
  subtitleLanguages: string[];
}): number =>
  filterBy.length +
  genres.length +
  years.length +
  tags.length +
  officialRatings.length +
  audioLanguages.length +
  subtitleLanguages.length;

/**
 * Returns the i18n key suffix under `library.sort_options.*` for a Jellyfin
 * sort key. Falls back to `Default` for unknown values.
 */
export const getSortOptionTranslationKey = (sortBy: SortByOption): string =>
  `library.sort_options.${sortBy}`;

/**
 * Returns the i18n key under `library.filter_states.*` for a play-state filter.
 */
export const getFilterStateTranslationKey = (filter: FilterByOption): string =>
  `library.filter_states.${filter}`;
