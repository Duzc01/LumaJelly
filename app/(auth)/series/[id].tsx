import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useAtom } from "jotai";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, useWindowDimensions, View } from "react-native";
import { AddToFavorites } from "@/components/AddToFavorites";
import { OutputButton } from "@/components/cast/OutputButton";
import {
  SingleItemDownloadedIcon,
  SingleItemDownloadIcon,
} from "@/components/common/DownloadIcons";
import {
  HeaderButton,
  HeaderButtonGroup,
} from "@/components/common/HeaderButton";
import { HeaderIcon } from "@/components/common/HeaderIcon";
import { Image } from "@/components/common/ServerImage";
import { DownloadItems } from "@/components/DownloadItem";
import { ItemDetailExtras } from "@/components/item/ItemDetailExtras";
import { ItemPeopleSections } from "@/components/item/ItemPeopleSections";
import { ParallaxScrollView } from "@/components/ParallaxPage";
import { SimilarItems } from "@/components/SimilarItems";
import {
  SeasonPicker,
  seasonIndexAtom,
} from "@/components/series/SeasonPicker";
import {
  SeriesActiveEpisodePanel,
  SeriesActiveEpisodePlaceholder,
} from "@/components/series/SeriesActiveEpisodePanel";
import { SeriesHeader } from "@/components/series/SeriesHeader";
import { TVSeriesPage } from "@/components/series/TVSeriesPage";
import { useSeriesQueries } from "@/components/series/useSeriesQueries";
import { SyncPlayButton } from "@/components/syncplay/SyncPlayButton";
import { HillsTheme } from "@/constants/Colors";
import { LOGO_HEIGHT } from "@/constants/Images";
import { useItemAmbientPalette } from "@/hooks/useItemAmbientPalette";
import { useLeaveWhenGone } from "@/hooks/useLeaveWhenGone";
import { usePlayMedia } from "@/hooks/usePlayMedia";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { playableQueueItems, useShuffleQueue } from "@/hooks/useShuffleQueue";
import { useDownload } from "@/providers/DownloadProvider";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { OfflineModeProvider } from "@/providers/OfflineModeProvider";
import { isNativeChromeActive, useSettings } from "@/utils/atoms/settings";
import { toBitrateRequest } from "@/utils/bitrate";
import { getDefaultPlaySettings } from "@/utils/jellyfin/getDefaultPlaySettings";
import { getItemImageUrl } from "@/utils/jellyfin/image/getItemImageUrl";
import { storage } from "@/utils/mmkv";
import { episodePlaybackQuery } from "@/utils/nativePlayer/episodePlaybackQuery";
import { getSeriesPlaybackTarget } from "@/utils/seriesPlaybackTarget";

// Height of the backdrop header, in layout points.
const HEADER_HEIGHT = 400;

const page: React.FC = () => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const params = useLocalSearchParams();
  const {
    id: seriesId,
    seasonIndex,
    offline: offlineParam,
  } = params as {
    id: string;
    seasonIndex?: string;
    offline?: string;
  };

  const isOffline = offlineParam === "true";
  const [, setSeasonIndexState] = useAtom(seasonIndexAtom);
  const processedSeasonRequest = useRef<string | null>(null);
  const requestedSeasonIndex = useMemo(() => {
    if (seasonIndex === undefined) return undefined;
    const requested = Number(seasonIndex);
    return Number.isFinite(requested) ? requested : undefined;
  }, [seasonIndex]);

  const [api] = useAtom(apiAtom);
  const [user] = useAtom(userAtom);
  const queryClient = useQueryClient();
  const { startShuffle } = useShuffleQueue();
  const playMedia = usePlayMedia();
  const { settings } = useSettings();
  const { getDownloadedItemById } = useDownload();
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | null>(
    null,
  );

  // The series and its episodes, from the server or, offline, from the
  // downloads. Covered by components/series/useSeriesQueries.test.tsx.
  const { item, allEpisodes, isLoading } = useSeriesQueries(
    seriesId,
    isOffline,
  );

  useEffect(() => {
    setSelectedEpisodeId(null);
  }, [seriesId]);

  // Offline, the series is nothing but its downloaded episodes, so the series
  // query answers null once the last one is deleted. There is nothing left to
  // show here: go back to the downloads instead of leaving an empty screen.
  useLeaveWhenGone(isOffline && item === null);

  // For offline mode, use stored base64 image
  const base64Image = useMemo(() => {
    if (isOffline) {
      return storage.getString(seriesId);
    }
    return null;
  }, [isOffline, seriesId]);

  const backdropUrl = useMemo(() => {
    if (isOffline && base64Image) {
      return `data:image/jpeg;base64,${base64Image}`;
    }
    return getItemImageUrl(api, item, "backdrop", {
      width: windowWidth,
      height: HEADER_HEIGHT,
    });
  }, [isOffline, base64Image, api, item, windowWidth]);

  const ambientPalette = useItemAmbientPalette({
    item,
    imageUrl: isOffline ? null : backdropUrl,
    preferBackdrop: true,
    disabled: Platform.isTV || isOffline,
  });

  const logoUrl = useMemo(() => {
    if (isOffline) {
      return null; // No logo in offline mode
    }
    return getItemImageUrl(api, item, "logo", {
      height: LOGO_HEIGHT,
    });
  }, [isOffline, api, item]);

  useEffect(() => {
    if (requestedSeasonIndex === undefined) {
      processedSeasonRequest.current = null;
      return;
    }
    if (allEpisodes === undefined) return;

    const requestKey = `${seriesId}:${requestedSeasonIndex}`;
    if (processedSeasonRequest.current === requestKey) return;
    processedSeasonRequest.current = requestKey;

    const seasonExists = allEpisodes.some(
      (episode) => episode.ParentIndexNumber === requestedSeasonIndex,
    );
    if (!seasonExists) return;

    setSeasonIndexState((state) => {
      if (state[seriesId] === requestedSeasonIndex) return state;
      return { ...state, [seriesId]: requestedSeasonIndex };
    });
  }, [allEpisodes, requestedSeasonIndex, seriesId, setSeasonIndexState]);

  const playbackTarget = useMemo(
    () => getSeriesPlaybackTarget(allEpisodes ?? []),
    [allEpisodes],
  );

  const activeEpisode = useMemo(() => {
    if (selectedEpisodeId && allEpisodes?.length) {
      const selected = allEpisodes.find((ep) => ep.Id === selectedEpisodeId);
      if (selected) return selected;
    }
    return playbackTarget;
  }, [allEpisodes, playbackTarget, selectedEpisodeId]);

  const episodeId = activeEpisode?.Id;
  const prefetchEpisode =
    !Platform.isTV && !isOffline && isNativeChromeActive(settings);
  useEffect(() => {
    if (!prefetchEpisode || !api || !user?.Id || !episodeId) return;
    void queryClient.prefetchQuery(
      episodePlaybackQuery(api, user.Id, episodeId),
    );
  }, [api, user?.Id, episodeId, prefetchEpisode, queryClient]);

  const handleSelectEpisode = useCallback((episode: BaseItemDto) => {
    if (!episode.Id) return;
    setSelectedEpisodeId(episode.Id);
  }, []);

  const handlePlayEpisode = useCallback(
    (episode: BaseItemDto) => {
      if (!episode.Id) return;
      setSelectedEpisodeId(episode.Id);
      const positionTicks = episode.UserData?.PlaybackPositionTicks ?? 0;
      const downloadedItem = getDownloadedItemById(episode.Id);
      if (isOffline && downloadedItem) {
        void playMedia(
          {
            itemId: episode.Id,
            offline: true,
            playbackPositionTicks: positionTicks,
          },
          { item: episode },
        );
        return;
      }
      const { mediaSource, audioIndex, subtitleIndex, bitrate } =
        getDefaultPlaySettings(episode, settings);
      void playMedia(
        {
          itemId: episode.Id,
          audioIndex,
          subtitleIndex,
          mediaSourceId: mediaSource?.Id ?? undefined,
          bitrateValue: toBitrateRequest(bitrate),
          offline: isOffline,
          playbackPositionTicks: positionTicks,
        },
        { item: episode },
      );
    },
    [getDownloadedItemById, isOffline, playMedia, settings],
  );

  const primaryPlayAction = useMemo(() => {
    if (!activeEpisode?.Id) {
      return isLoading && !isOffline ? (
        <SeriesActiveEpisodePlaceholder />
      ) : null;
    }
    return (
      <SeriesActiveEpisodePanel episode={activeEpisode} isOffline={isOffline} />
    );
  }, [activeEpisode, isLoading, isOffline]);

  const initialSeasonIndex = useMemo(() => {
    if (requestedSeasonIndex !== undefined) return requestedSeasonIndex;
    return playbackTarget?.ParentIndexNumber ?? undefined;
  }, [playbackTarget, requestedSeasonIndex]);

  useEffect(() => {
    // The TV page has its own Shuffle button, with a choice of season.
    // startShuffle is covered by hooks/useLibraryPlayQueue.test.tsx.
    // Counted the way the queue is built: a series of placeholders for
    // missing episodes has nothing to shuffle, and one episode is no shuffle.
    const shuffleButton =
      !Platform.isTV &&
      allEpisodes &&
      playableQueueItems(allEpisodes).length > 1 ? (
        <HeaderButton
          onPress={() => startShuffle(allEpisodes, { isOffline })}
          accessibilityRole='button'
          accessibilityLabel={t("player.shuffle")}
        >
          <HeaderIcon name='shuffle' />
        </HeaderButton>
      ) : null;

    // The other header buttons need the server; shuffling downloads does not.
    if (isOffline) {
      navigation.setOptions({
        headerRight: () => shuffleButton,
      });
      return;
    }

    navigation.setOptions({
      headerRight: () =>
        !isLoading && item && allEpisodes && allEpisodes.length > 0 ? (
          <HeaderButtonGroup>
            {!Platform.isTV && <OutputButton offline={isOffline} />}
            {shuffleButton}
            {!Platform.isTV && !isOffline && (
              <SyncPlayButton items={allEpisodes} title={item.Name} />
            )}
            <AddToFavorites item={item} />
            {!Platform.isTV && (
              <DownloadItems
                size='large'
                title={t("item_card.download.download_series")}
                items={allEpisodes}
                MissingDownloadIconComponent={SingleItemDownloadIcon}
                DownloadedIconComponent={SingleItemDownloadedIcon}
              />
            )}
          </HeaderButtonGroup>
        ) : null,
    });
  }, [allEpisodes, isLoading, item, isOffline, startShuffle]);

  if (!item) {
    if (Platform.isTV) return null;
    return (
      <View
        className='flex-1'
        style={{ backgroundColor: HillsTheme.background }}
      >
        <View
          style={{
            height: HEADER_HEIGHT,
            backgroundColor: HillsTheme.surface,
          }}
        />
        <View className='px-4 pt-5 gap-3'>
          <View className='h-7 w-2/3 rounded-md bg-white/10' />
          <View className='h-4 w-1/3 rounded bg-white/10' />
          <View className='h-12 w-full rounded-xl bg-white/10 mt-2' />
          <View className='h-20 w-full rounded-lg bg-white/5 mt-1' />
        </View>
      </View>
    );
  }

  // TV version
  if (Platform.isTV) {
    return (
      <OfflineModeProvider isOffline={isOffline}>
        <TVSeriesPage
          item={item}
          allEpisodes={allEpisodes}
          isLoading={isLoading}
          initialSeasonIndex={initialSeasonIndex}
        />
      </OfflineModeProvider>
    );
  }

  return (
    <OfflineModeProvider isOffline={isOffline}>
      <ParallaxScrollView
        headerHeight={HEADER_HEIGHT}
        ambientPalette={ambientPalette}
        headerImage={
          backdropUrl ? (
            <Image
              source={{
                uri: backdropUrl,
              }}
              style={{
                width: "100%",
                height: "100%",
              }}
            />
          ) : (
            <View
              style={{
                width: "100%",
                height: "100%",
                backgroundColor: "#1a1a1a",
              }}
            />
          )
        }
        logo={
          logoUrl ? (
            <Image
              source={{
                uri: logoUrl,
              }}
              style={{
                height: LOGO_HEIGHT,
                width: "100%",
              }}
              contentFit='contain'
            />
          ) : undefined
        }
      >
        <View
          className='flex flex-col pt-2'
          style={{ paddingBottom: insets.bottom + 24 }}
        >
          <SeriesHeader
            item={item}
            actionSlot={primaryPlayAction}
            overviewOverride={activeEpisode?.Overview}
          />
          {allEpisodes !== undefined && (
            <SeasonPicker
              item={item}
              initialSeasonIndex={initialSeasonIndex}
              selectedEpisodeId={activeEpisode?.Id ?? null}
              onSelectEpisode={handleSelectEpisode}
              onPlayEpisode={handlePlayEpisode}
            />
          )}
          {!isOffline && <ItemPeopleSections item={item} className='mt-4' />}
          {!isOffline && <SimilarItems item={item} className='mt-4' />}
          <ItemDetailExtras item={item} />
        </View>
      </ParallaxScrollView>
    </OfflineModeProvider>
  );
};

export default page;
