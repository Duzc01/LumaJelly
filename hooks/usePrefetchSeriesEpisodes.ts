import type { Api } from "@jellyfin/sdk";
import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { getShowApi } from "@jellyfin/sdk/lib/utils/api";
import { QueryClientContext } from "@tanstack/react-query";
import { useStore } from "jotai";
import { useCallback, useContext } from "react";
import { Platform } from "react-native";
import { SERIES_DETAIL_STALE_TIME_MS } from "@/constants/Query";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { useOfflineMode } from "@/providers/OfflineModeProvider";

export const seriesPreviewQueryKey = (seriesId: string) =>
  ["series-preview", seriesId] as const;

export function buildSeriesPreviewItem(item: BaseItemDto): BaseItemDto | null {
  if (item.Type === "Series" && item.Id) {
    return item;
  }
  if (item.Type === "Season" && item.SeriesId) {
    return {
      Id: item.SeriesId,
      Type: "Series",
      Name: item.SeriesName ?? item.Name,
      ProductionYear: item.ProductionYear,
      BackdropImageTags: item.ParentBackdropImageTags,
      ImageTags: item.SeriesPrimaryImageTag
        ? { Primary: item.SeriesPrimaryImageTag }
        : item.ImageTags,
    };
  }
  return null;
}

export function seriesEpisodesQuery(
  seriesId: string,
  api: Api | null,
  userId: string | undefined,
) {
  return {
    queryKey: ["AllEpisodes", seriesId, false, null],
    staleTime: SERIES_DETAIL_STALE_TIME_MS,
    queryFn: async () => {
      if (!api || !userId) return [];
      const response = await getShowApi(api).getEpisodes({
        seriesId,
        userId,
        enableUserData: true,
        fields: ["MediaSources", "MediaStreams", "Overview", "Trickplay"],
      });
      return response.data.Items ?? [];
    },
  };
}

export function usePrefetchSeriesEpisodes() {
  const client = useContext(QueryClientContext);
  const store = useStore();
  const offline = useOfflineMode();
  return useCallback(
    (item: BaseItemDto) => {
      if (Platform.isTV || offline || !client) return;
      const seriesId =
        item.Type === "Series"
          ? item.Id
          : item.Type === "Season"
            ? item.SeriesId
            : null;
      if (!seriesId) return;
      const api = store.get(apiAtom);
      const userId = store.get(userAtom)?.Id;
      if (!api || !userId) return;
      const preview = buildSeriesPreviewItem(item);
      if (preview) {
        client.setQueryData(seriesPreviewQueryKey(seriesId), preview);
      }
      return client.prefetchQuery(seriesEpisodesQuery(seriesId, api, userId));
    },
    [client, store, offline],
  );
}
