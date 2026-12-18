import type { Api } from "@jellyfin/sdk";
import type {
  BaseItemDto,
  BaseItemKind,
} from "@jellyfin/sdk/lib/generated-client/models";
import { getLibraryApi } from "@jellyfin/sdk/lib/utils/api";

const RESUME_TYPES: BaseItemKind[] = [
  "Movie",
  "Video",
  "MusicVideo",
  "Episode",
];

export const lastPlayedTime = (item: BaseItemDto) =>
  Date.parse(item.UserData?.LastPlayedDate ?? "") || 0;

/** One resume point per show, within a single server and user. */
export function resumeCards(items: BaseItemDto[]): BaseItemDto[] {
  const seen = new Set<string>();
  const cards: BaseItemDto[] = [];
  // Stable order keeps the server's choice when playback dates are missing or tied.
  for (const item of [...items].sort(
    (a, b) => lastPlayedTime(b) - lastPlayedTime(a),
  )) {
    const data = item.UserData;
    if (
      !item.Id ||
      !item.Type ||
      !RESUME_TYPES.includes(item.Type) ||
      item.IsFolder ||
      item.IsPlaceHolder ||
      item.LocationType === "Virtual" ||
      !data ||
      data.Played
    ) {
      continue;
    }

    const position = data.PlaybackPositionTicks ?? 0;
    const duration = item.RunTimeTicks ?? 0;
    const percentage =
      data.PlayedPercentage || (duration > 0 ? (position / duration) * 100 : 0);
    if ((percentage <= 0 && position <= 0) || percentage >= 100) continue;

    const keys = [item.Id];
    if (item.Type === "Episode") {
      if (item.SeriesId) keys.push(`series:${item.SeriesId}`);
      if (item.SeasonId) keys.push(`season:${item.SeasonId}`);
    }
    if (keys.some((key) => seen.has(key))) continue;
    for (const key of keys) seen.add(key);
    cards.push(
      percentage > 0 && !data.PlayedPercentage
        ? { ...item, UserData: { ...data, PlayedPercentage: percentage } }
        : item,
    );
  }
  return cards;
}

export async function getContinueWatching(
  api: Api,
  userId: string,
  limit: number,
  parentId?: string,
): Promise<BaseItemDto[]> {
  const { data } = await getLibraryApi(api).getResumeItems({
    userId,
    parentId,
    includeItemTypes: RESUME_TYPES,
    enableUserData: true,
    limit,
    enableImageTypes: ["Primary", "Backdrop", "Thumb"],
    imageTypeLimit: 1,
    fields: ["PrimaryImageAspectRatio"],
  });
  return resumeCards(data.Items ?? []);
}
