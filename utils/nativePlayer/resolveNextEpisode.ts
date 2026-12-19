import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";

/**
 * Finds the next navigable episode after `currentItemId` in an ordered season
 * episode map (populated from `getEpisodes` or downloaded episodes). Serves as
 * a fallback when the `adjacentTo` query is still loading or transiently fails.
 */
export function resolveNextEpisodeFromMap(
  currentItemId: string | null | undefined,
  episodeMap: ReadonlyMap<string, BaseItemDto>,
): BaseItemDto | null {
  if (
    !currentItemId ||
    episodeMap.size === 0 ||
    !episodeMap.has(currentItemId)
  ) {
    return null;
  }
  let foundCurrent = false;
  for (const [id, episode] of episodeMap) {
    if (!foundCurrent) {
      if (id === currentItemId) {
        foundCurrent = true;
      }
      continue;
    }
    if (
      episode.Id &&
      episode.Id !== currentItemId &&
      episode.LocationType !== "Virtual"
    ) {
      return episode;
    }
  }
  return null;
}
