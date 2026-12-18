import type { Api } from "@jellyfin/sdk";
import { SERIES_DETAIL_STALE_TIME_MS } from "@/constants/Query";
import { getUserItemData } from "@/utils/jellyfin/user-library/getUserItemData";

export const episodePlaybackQuery = (
  api: Api,
  userId: string,
  itemId: string,
) => ({
  queryKey: ["episode-playback", api.basePath, userId, itemId] as const,
  staleTime: SERIES_DETAIL_STALE_TIME_MS,
  retry: false,
  networkMode: "always" as const,
  queryFn: async () => {
    const item = await getUserItemData({ api, userId, itemId });
    if (!item || item.Id !== itemId) {
      throw new Error("Unexpected episode response");
    }
    return item;
  },
});
