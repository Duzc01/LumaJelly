import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { type PropsWithChildren, useCallback } from "react";
import {
  Platform,
  TouchableOpacity,
  type TouchableOpacityProps,
} from "react-native";
import useRouter from "@/hooks/useAppRouter";
import { useItemActionSheet } from "@/hooks/useItemActionSheet";
import { usePrefetchSeriesEpisodes } from "@/hooks/usePrefetchSeriesEpisodes";

interface Props extends TouchableOpacityProps {
  item: BaseItemDto;
}

const isAudiobookLibrary = (item: BaseItemDto) =>
  !Platform.isTV && "CollectionType" in item && item.CollectionType === "books";

export const itemRouter = (item: BaseItemDto, _from?: string) => {
  if ("CollectionType" in item && item.CollectionType === "livetv") {
    return "/(auth)/livetv";
  }

  if ("CollectionType" in item && item.CollectionType === "music") {
    return `/(auth)/music/${item.Id}`;
  }

  // Audiobooks have no TV player: TV keeps the generic library.
  if (isAudiobookLibrary(item)) {
    return `/(auth)/audiobooks/${item.Id}`;
  }

  if (item.Type === "Series") {
    return `/(auth)/series/${item.Id}`;
  }

  if (item.Type === "Season" && item.SeriesId) {
    const query =
      item.IndexNumber != null ? `?seasonIndex=${item.IndexNumber}` : "";
    return `/(auth)/series/${item.SeriesId}${query}`;
  }

  if (item.Type === "Person") {
    return `/(auth)/persons/${item.Id}`;
  }

  if (item.Type === "Studio") {
    return `/(auth)/studios/${item.Id}`;
  }

  if (item.Type === "BoxSet") {
    return `/(auth)/collections/${item.Id}`;
  }

  if (item.Type === "UserView") {
    return `/(auth)/collections/${item.Id}`;
  }

  if (item.Type === "CollectionFolder") {
    return `/(auth)/${item.Id}`;
  }

  if (item.Type === "Playlist") {
    return `/(auth)/${item.Id}`;
  }

  return `/(auth)/items/page?id=${item.Id}`;
};

export const getItemNavigation = (item: BaseItemDto, _from?: string) => {
  if ("CollectionType" in item && item.CollectionType === "livetv") {
    return {
      pathname: "/livetv" as const,
    };
  }

  if ("CollectionType" in item && item.CollectionType === "music") {
    return {
      pathname: "/music/[libraryId]" as const,
      params: { libraryId: item.Id! },
    };
  }

  if (isAudiobookLibrary(item)) {
    return {
      pathname: "/audiobooks/[libraryId]" as const,
      params: { libraryId: item.Id! },
    };
  }

  // One file of a book, which may have more: the book page finds them.
  if (item.Type === "AudioBook" && !Platform.isTV) {
    return {
      pathname: "/audiobooks/book/[bookId]" as const,
      params: { bookId: item.Id! },
    };
  }

  if (item.Type === "Series") {
    return {
      pathname: "/series/[id]" as const,
      params: { id: item.Id! },
    };
  }

  if (item.Type === "Season" && item.SeriesId) {
    return {
      pathname: "/series/[id]" as const,
      params: {
        id: item.SeriesId,
        ...(item.IndexNumber != null && {
          seasonIndex: item.IndexNumber.toString(),
        }),
      },
    };
  }

  if (item.Type === "Person") {
    return {
      pathname: "/persons/[personId]" as const,
      params: { personId: item.Id! },
    };
  }

  if (item.Type === "Studio") {
    return {
      pathname: "/studios/[studioId]" as const,
      params: { studioId: item.Id! },
    };
  }

  if (item.Type === "BoxSet" || item.Type === "UserView") {
    return {
      pathname: "/collections/[collectionId]" as const,
      params: { collectionId: item.Id! },
    };
  }

  if (item.Type === "CollectionFolder") {
    return {
      pathname: "/[libraryId]" as const,
      params: { libraryId: item.Id! },
    };
  }

  // Music types - use shared routes for proper back navigation
  if (item.Type === "MusicArtist") {
    return {
      pathname: "/music/artist/[artistId]" as const,
      params: { artistId: item.Id! },
    };
  }

  if (item.Type === "MusicAlbum") {
    return {
      pathname: "/music/album/[albumId]" as const,
      params: { albumId: item.Id! },
    };
  }

  if (item.Type === "Audio") {
    // Navigate to the album if available, otherwise to the item page
    if (item.AlbumId) {
      return {
        pathname: "/music/album/[albumId]" as const,
        params: { albumId: item.AlbumId },
      };
    }
    return {
      pathname: "/items/page" as const,
      params: { id: item.Id! },
    };
  }

  if (item.Type === "Playlist") {
    if (Platform.isTV) {
      return {
        pathname: "/[libraryId]" as const,
        params: { libraryId: item.Id! },
      };
    }
    return {
      pathname: "/music/playlist/[playlistId]" as const,
      params: { playlistId: item.Id! },
    };
  }

  // Default case - items page
  return {
    pathname: "/items/page" as const,
    params: { id: item.Id! },
  };
};

export const TouchableItemRouter: React.FC<PropsWithChildren<Props>> = ({
  item,
  children,
  ...props
}) => {
  const router = useRouter();
  const showActionSheet = useItemActionSheet(item);
  const prefetchSeriesEpisodes = usePrefetchSeriesEpisodes();

  const handlePress = useCallback(() => {
    // Force music libraries to navigate via the explicit string route.
    // This avoids losing the dynamic [libraryId] param when going through a nested navigator.
    if (
      ("CollectionType" in item && item.CollectionType === "music") ||
      isAudiobookLibrary(item)
    ) {
      router.push(itemRouter(item) as any);
      return;
    }

    void prefetchSeriesEpisodes(item);
    const navigation = getItemNavigation(item);
    router.push(navigation as any);
  }, [item, prefetchSeriesEpisodes, router]);

  return (
    <TouchableOpacity
      onLongPress={showActionSheet}
      onPress={handlePress}
      {...props}
    >
      {children}
    </TouchableOpacity>
  );
};
