import { Ionicons } from "@expo/vector-icons";
import type {
  BaseItemDto,
  BaseItemKind,
  CollectionType,
} from "@jellyfin/sdk/lib/generated-client/models";
import { getLibraryApi, getLiveTvApi } from "@jellyfin/sdk/lib/utils/api";
import { useQuery } from "@tanstack/react-query";
import { useAtom } from "jotai";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  TouchableOpacity,
  type TouchableOpacityProps,
  useWindowDimensions,
  View,
} from "react-native";
import { Image } from "@/components/common/ServerImage";
import { Text } from "@/components/common/Text";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { useSettings } from "@/utils/atoms/settings";
import { getItemImageUrl } from "@/utils/jellyfin/image/getItemImageUrl";
import type { ServerSession } from "@/utils/multiServer";
import { TouchableItemRouter } from "../common/TouchableItemRouter";

interface Props extends TouchableOpacityProps {
  library: BaseItemDto;
  server?: ServerSession;
  showServerLabel?: boolean;
  onPressLibrary?: () => void;
}

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const icons: Record<CollectionType, IconName> = {
  movies: "film",
  tvshows: "tv",
  music: "musical-notes",
  books: "book",
  homevideos: "videocam",
  boxsets: "albums",
  playlists: "list",
  folders: "folder",
  livetv: "tv",
  musicvideos: "musical-notes",
  photos: "images",
  trailers: "videocam",
  unknown: "help-circle",
} as const;

/** The cover image's height (`h-24`), in points. */
const CARD_HEIGHT = 96;

/** The thumbnail beside the title: the card less its `p-2`, at 2:1. */
const THUMBNAIL_BOX = { width: 128, height: 64 };

export const LibraryItemCard: React.FC<Props> = ({
  library,
  server,
  showServerLabel = false,
  onPressLibrary,
  ...props
}) => {
  const [api] = useAtom(apiAtom);
  const [user] = useAtom(userAtom);
  const { settings } = useSettings();
  const { width: windowWidth } = useWindowDimensions();
  const isCover = settings?.libraryOptions?.imageStyle === "cover";
  const effectiveApi = server?.api?.basePath
    ? server.api
    : api?.basePath
      ? api
      : null;
  const effectiveUserId = server?.userId ?? user?.Id;
  const serverName = showServerLabel ? server?.serverName : undefined;

  const { t } = useTranslation();

  const url = useMemo(
    () =>
      getItemImageUrl(
        effectiveApi,
        library,
        "primary",
        isCover ? { width: windowWidth, height: CARD_HEIGHT } : THUMBNAIL_BOX,
      ),
    [effectiveApi, library, isCover, windowWidth],
  );

  const itemType = useMemo(() => {
    let _itemType: BaseItemKind | undefined;

    if (library.CollectionType === "movies") {
      _itemType = "Movie";
    } else if (library.CollectionType === "tvshows") {
      _itemType = "Series";
    } else if (library.CollectionType === "boxsets") {
      _itemType = "BoxSet";
    } else if (library.CollectionType === "homevideos") {
      _itemType = "Video";
    } else if (library.CollectionType === "musicvideos") {
      _itemType = "MusicVideo";
    }

    return _itemType;
  }, [library.CollectionType]);

  const itemTypeName = useMemo(() => {
    let nameStr: string;

    if (library.CollectionType === "movies") {
      nameStr = t("library.item_types.movies");
    } else if (library.CollectionType === "tvshows") {
      nameStr = t("library.item_types.series");
    } else if (library.CollectionType === "boxsets") {
      nameStr = t("library.item_types.boxsets");
    } else if (library.CollectionType === "livetv") {
      nameStr = t("live_tv.tabs.channels");
    } else {
      nameStr = t("library.item_types.items");
    }

    return nameStr;
  }, [library.CollectionType]);

  const { data: itemsCount } = useQuery({
    queryKey: [
      "library-count",
      effectiveApi?.basePath,
      effectiveUserId,
      library.Id,
    ],
    queryFn: async () => {
      if (!effectiveApi) return null;
      // Channels aren't children of the Live TV view, so getItems counts 0.
      // Jellyfin 12 treats limit 0 as no limit, so ask for one channel.
      if (library.CollectionType === "livetv") {
        const response = await getLiveTvApi(effectiveApi).getLiveTvChannels({
          userId: effectiveUserId,
          limit: 1,
          addCurrentProgram: false,
        });
        return response.data.TotalRecordCount;
      }
      const response = await getLibraryApi(effectiveApi).getItems({
        userId: effectiveUserId,
        parentId: library.Id,
        recursive: true,
        limit: 0,
        includeItemTypes: itemType ? [itemType] : undefined,
      });
      return response.data.TotalRecordCount;
    },
    // The card can mount before the api is restored.
    enabled: !!effectiveApi,
  });

  const wrapCard = (content: React.ReactNode, className?: string) => {
    if (onPressLibrary) {
      return (
        <TouchableOpacity
          className={className}
          onPress={onPressLibrary}
          {...props}
        >
          {content}
        </TouchableOpacity>
      );
    }
    return (
      <TouchableItemRouter item={library} className={className} {...props}>
        {content}
      </TouchableItemRouter>
    );
  };

  if (settings?.libraryOptions?.display === "row") {
    return wrapCard(
      <View className='flex flex-row items-center w-full relative '>
        <Ionicons
          name={icons[library.CollectionType!] || "folder"}
          size={22}
          color={"#e5e5e5"}
        />
        <View className='px-4 flex-1'>
          <Text className='text-start text-neutral-200' numberOfLines={1}>
            {library.Name}
          </Text>
          {serverName ? (
            <Text className='text-xs text-neutral-400' numberOfLines={1}>
              {serverName}
            </Text>
          ) : null}
        </View>
        {settings?.libraryOptions?.showStats && (
          <Text className='font-bold text-xs text-neutral-500 text-start ml-auto'>
            {itemsCount} {itemTypeName}
          </Text>
        )}
      </View>,
      "w-full px-4",
    );
  }

  if (isCover) {
    const showTitle = settings?.libraryOptions?.showTitles || !url;
    const subtitleParts = [
      serverName,
      settings?.libraryOptions?.showStats && itemsCount != null
        ? `${itemsCount} ${itemTypeName}`
        : null,
    ].filter(Boolean);
    const showSubtitle = subtitleParts.length > 0;

    return wrapCard(
      <View className='flex flex-col w-full'>
        <View className='w-full h-24 rounded-xl overflow-hidden bg-neutral-900 border border-white/10 items-center justify-center'>
          {url ? (
            <Image
              source={{ uri: url }}
              style={{
                width: "100%",
                height: "100%",
              }}
              contentFit='cover'
              cachePolicy={"memory-disk"}
            />
          ) : (
            <Ionicons
              name={icons[library.CollectionType!] || "folder"}
              size={28}
              color='rgba(255,255,255,0.42)'
            />
          )}
        </View>
        {(showTitle || showSubtitle) && (
          <View className='pt-2 px-1'>
            {/* Without artwork, the name is all that tells the card apart. */}
            {showTitle && (
              <Text
                className='font-semibold text-sm text-start'
                numberOfLines={1}
              >
                {library.Name}
              </Text>
            )}
            {showSubtitle && (
              <Text
                className='text-xs text-start text-neutral-400 mt-0.5'
                numberOfLines={1}
              >
                {subtitleParts.join(" · ")}
              </Text>
            )}
          </View>
        )}
      </View>,
      "w-full",
    );
  }

  return wrapCard(
    <View className='flex flex-row items-center justify-between rounded-xl w-full relative border bg-neutral-900 border-neutral-900 h-20'>
      <View className='flex flex-col flex-1'>
        <Text className='font-bold text-lg text-start px-4' numberOfLines={1}>
          {library.Name}
        </Text>
        {(settings?.libraryOptions?.showStats || serverName) && (
          <Text
            className='font-bold text-xs text-neutral-500 text-start px-4'
            numberOfLines={1}
          >
            {[
              serverName,
              settings?.libraryOptions?.showStats && itemsCount != null
                ? `${itemsCount} ${itemTypeName}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        )}
      </View>
      {url && (
        <View className='p-2'>
          <Image
            source={{ uri: url }}
            className='h-full aspect-[2/1] object-cover rounded-lg overflow-hidden'
          />
        </View>
      )}
    </View>,
  );
};
