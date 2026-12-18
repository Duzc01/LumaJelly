import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";

const seasonIndexKey = (
  seriesId: string | null | undefined,
  seasonNumber: number | null | undefined,
): string | null =>
  seriesId && seasonNumber != null ? `${seriesId}:${seasonNumber}` : null;

const episodeSeasonGroupKey = (item: BaseItemDto): string | null => {
  if (!item.SeriesId) return null;
  if (item.SeasonId) return `id:${item.SeriesId}:${item.SeasonId}`;
  if (item.ParentIndexNumber != null) {
    return `idx:${item.SeriesId}:${item.ParentIndexNumber}`;
  }
  return null;
};

const buildSeasonEntryFromEpisodes = (episodes: BaseItemDto[]): BaseItemDto => {
  const first = episodes[0];
  const seasonId =
    first.SeasonId ??
    `${first.SeriesId}:season:${first.ParentIndexNumber ?? 0}`;

  const hasExplicitSeasonPrimary =
    Boolean(first.SeasonId) &&
    first.ParentPrimaryImageItemId === first.SeasonId &&
    Boolean(first.ParentPrimaryImageTag);
  const hasExplicitSeasonThumb =
    Boolean(first.SeasonId) &&
    first.ParentThumbItemId === first.SeasonId &&
    Boolean(first.ParentThumbImageTag);

  const imageTags: Record<string, string> = {};
  if (hasExplicitSeasonPrimary && first.ParentPrimaryImageTag) {
    imageTags.Primary = first.ParentPrimaryImageTag;
  }
  if (hasExplicitSeasonThumb && first.ParentThumbImageTag) {
    imageTags.Thumb = first.ParentThumbImageTag;
  }

  const allPlayed =
    episodes.length > 0 &&
    episodes.every((episode) => episode.UserData?.Played === true);
  const unplayedCount = episodes.reduce(
    (count, episode) => (episode.UserData?.Played === true ? count : count + 1),
    0,
  );

  return {
    Id: seasonId,
    Type: "Season",
    Name:
      first.SeasonName ??
      (first.ParentIndexNumber != null
        ? `Season ${first.ParentIndexNumber}`
        : (first.SeriesName ?? first.Name)),
    SeriesId: first.SeriesId,
    SeriesName: first.SeriesName,
    IndexNumber: first.ParentIndexNumber,
    ProductionYear: first.ProductionYear,
    ...(Object.keys(imageTags).length > 0 ? { ImageTags: imageTags } : {}),
    SeriesPrimaryImageTag: first.SeriesPrimaryImageTag,
    SeriesThumbImageTag: first.SeriesThumbImageTag,
    ParentThumbItemId: first.ParentThumbItemId,
    ParentThumbImageTag: first.ParentThumbImageTag,
    ParentBackdropItemId: first.ParentBackdropItemId,
    ParentBackdropImageTags: first.ParentBackdropImageTags,
    UserData: {
      Key: first.UserData?.Key ?? seasonId,
      Played: allPlayed,
      UnplayedItemCount: allPlayed ? 0 : unplayedCount,
    },
  };
};

/**
 * Collapses season/episode hierarchies in the library "All" tab so multi-episode
 * seasons show a single entry card (leading to the series detail page) while
 * standalone items (movies, single videos, or ungrouped single episodes) stay
 * laid out flat.
 */
export const groupLibraryItems = (items: BaseItemDto[]): BaseItemDto[] => {
  let hasSeasonOrEpisode = false;
  const seriesIds = new Set<string>();
  const seasonIds = new Set<string>();
  const seasonIndexKeys = new Set<string>();

  for (const item of items) {
    if (item.Type === "Series" && item.Id) {
      seriesIds.add(item.Id);
    } else if (item.Type === "Season") {
      hasSeasonOrEpisode = true;
      if (item.Id) seasonIds.add(item.Id);
      const key = seasonIndexKey(item.SeriesId, item.IndexNumber);
      if (key) seasonIndexKeys.add(key);
    } else if (item.Type === "Episode") {
      hasSeasonOrEpisode = true;
    }
  }

  if (!hasSeasonOrEpisode) return items;

  const episodeGroups = new Map<string, BaseItemDto[]>();
  for (const item of items) {
    if (item.Type !== "Episode") continue;
    if (item.SeriesId && seriesIds.has(item.SeriesId)) continue;
    if (
      (item.SeasonId && seasonIds.has(item.SeasonId)) ||
      (item.ParentId && seasonIds.has(item.ParentId))
    ) {
      continue;
    }
    const idxKey = seasonIndexKey(item.SeriesId, item.ParentIndexNumber);
    if (idxKey && seasonIndexKeys.has(idxKey)) continue;

    const groupKey = episodeSeasonGroupKey(item);
    if (!groupKey) continue;
    const list = episodeGroups.get(groupKey);
    if (list) {
      list.push(item);
    } else {
      episodeGroups.set(groupKey, [item]);
    }
  }

  const emittedGroups = new Set<string>();
  const result: BaseItemDto[] = [];

  for (const item of items) {
    if (item.Type === "Season") {
      if (item.SeriesId && seriesIds.has(item.SeriesId)) continue;
      result.push(item);
      continue;
    }

    if (item.Type === "Episode") {
      if (item.SeriesId && seriesIds.has(item.SeriesId)) continue;
      if (
        (item.SeasonId && seasonIds.has(item.SeasonId)) ||
        (item.ParentId && seasonIds.has(item.ParentId))
      ) {
        continue;
      }
      const idxKey = seasonIndexKey(item.SeriesId, item.ParentIndexNumber);
      if (idxKey && seasonIndexKeys.has(idxKey)) continue;

      const groupKey = episodeSeasonGroupKey(item);
      if (groupKey) {
        const group = episodeGroups.get(groupKey);
        if (group && group.length > 1) {
          if (!emittedGroups.has(groupKey)) {
            emittedGroups.add(groupKey);
            result.push(buildSeasonEntryFromEpisodes(group));
          }
          continue;
        }
      }
      result.push(item);
      continue;
    }

    result.push(item);
  }

  return result;
};
