import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client";
import { getUserDataApi } from "@jellyfin/sdk/lib/utils/api";
import {
  type QueryFilters,
  type QueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { t } from "i18next";
import { atom, useAtom, useAtomValue, useStore } from "jotai";
import { useCallback, useEffect, useMemo } from "react";
import { toast } from "sonner-native";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { isJellyfinItem } from "@/utils/jellyfin/jellyfin";
import {
  buildCompositeItemId,
  buildServerSessionKey,
} from "@/utils/multiServer";

// A card can reopen its menu with the same snapshot long after a write.
// Only remember explicit changes, scoped to the account that made them.
const favoritesAtom = atom<Record<string, boolean>>({});

function isFavoriteList(queryKey: QueryKey) {
  const [family, section] = queryKey;
  if (family === "library-items") {
    return queryKey.some(
      (part) =>
        Array.isArray(part) &&
        (part.includes("IsFavorite") || part.includes("IsFavoriteOrLikes")),
    );
  }
  return (
    family === "hills-library-favorites" ||
    (family === "favorites" && section === "see-all") ||
    ((family === "home" || family === "watching") && section === "favorites")
  );
}

export const useFavorite = (
  item: BaseItemDto,
  source: "detail" | "menu" | "player" = "menu",
) => {
  const queryClient = useQueryClient();
  const store = useStore();
  const api = useAtomValue(apiAtom);
  const userId = useAtomValue(userAtom)?.Id;
  const [favorites, setFavorites] = useAtom(favoritesAtom);
  const itemId = item.Id;
  const key =
    api && userId && itemId
      ? buildCompositeItemId(
          buildServerSessionKey(api.basePath, userId),
          itemId,
        )
      : undefined;
  const mutationKey = useMemo(() => ["favorite", key] as const, [key]);
  const serverValue = item.UserData?.IsFavorite;
  const isFavorite = key ? (favorites[key] ?? serverValue) : serverValue;

  // A fresh detail response can reflect changes from another device. List
  // snapshots and queued songs must never undo a more recent toggle.
  useEffect(() => {
    if (source !== "detail" || !key || serverValue === undefined) return;
    if (queryClient.isMutating({ mutationKey })) return;
    setFavorites((prev) =>
      prev[key] === undefined || prev[key] === serverValue
        ? prev
        : { ...prev, [key]: serverValue },
    );
  }, [source, key, serverValue, queryClient, mutationKey, setFavorites]);

  const sameSession = () =>
    store.get(apiAtom) === api && store.get(userAtom)?.Id === userId;

  const favoriteMutation = useMutation({
    mutationKey,
    mutationFn: async (next: boolean) => {
      if (!api || !userId || !itemId)
        throw new Error("Missing favorite target");
      const userData = getUserDataApi(api);
      const request = { itemId, userId };
      const response = next
        ? await userData.markFavoriteItem(request)
        : await userData.unmarkFavoriteItem(request);
      if (response.data?.IsFavorite === !next) {
        throw new Error("Jellyfin did not apply the favorite change");
      }
      return response.data;
    },
    onMutate: (next) => {
      if (!key) return;
      const previous = favorites[key];
      setFavorites((prev) => ({ ...prev, [key]: next }));
      return { previous };
    },
    onError: (_error, _next, context) => {
      if (key && context) {
        setFavorites((prev) => {
          const restored = { ...prev };
          if (context.previous === undefined) delete restored[key];
          else restored[key] = context.previous;
          return restored;
        });
      }
      if (sameSession()) toast.error(t("common.something_went_wrong"));
    },
    onSuccess: (_data, next) => {
      if (!sameSession()) return;
      // Update only confirmed item data. The people query under the same
      // prefix holds an array, and play progress may have changed meanwhile.
      const details: QueryFilters = {
        predicate: ({ queryKey: [family, id, variant] }) =>
          id === itemId &&
          ((family === "item" && variant !== "people") ||
            (family === "series" && variant === false)),
      };
      queryClient.setQueriesData<BaseItemDto>(details, (old) =>
        isJellyfinItem(old)
          ? { ...old, UserData: { Key: "", ...old.UserData, IsFavorite: next } }
          : old,
      );
      void queryClient.invalidateQueries(details);
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) => isFavoriteList(queryKey),
      });
      if (source === "menu") {
        toast.success(
          t(
            next ? "music.playlists.added_to" : "music.playlists.removed_from",
            {
              name: t("tabs.favorites"),
            },
          ),
        );
      }
    },
  });

  const { mutate } = favoriteMutation;
  const toggleFavorite = useCallback(() => {
    if (!key) {
      toast.error(t("common.something_went_wrong"));
      return;
    }
    // Also covers two presses in the same render and a remounted header.
    if (!queryClient.isMutating({ mutationKey })) {
      mutate(!isFavorite);
    }
  }, [key, queryClient, mutationKey, mutate, isFavorite]);

  return { isFavorite, toggleFavorite, favoriteMutation };
};
