import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useAtom } from "jotai";
import type React from "react";
import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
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
import { Text } from "@/components/common/Text";
import { DownloadItems } from "@/components/DownloadItem";
import { ItemDetailExtras } from "@/components/item/ItemDetailExtras";
import { ItemPeopleSections } from "@/components/item/ItemPeopleSections";
import { ParallaxScrollView } from "@/components/ParallaxPage";
import { SimilarItems } from "@/components/SimilarItems";
import { NextUp } from "@/components/series/NextUp";
import {
  SeasonPicker,
  seasonIndexAtom,
} from "@/components/series/SeasonPicker";
import { SeriesHeader } from "@/components/series/SeriesHeader";
import { TVSeriesPage } from "@/components/series/TVSeriesPage";
import { useSeriesQueries } from "@/components/series/useSeriesQueries";
import { SyncPlayButton } from "@/components/syncplay/SyncPlayButton";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/constants/BottomNav";
import { HillsTheme } from "@/constants/Colors";
import { LOGO_HEIGHT } from "@/constants/Images";
import useRouter from "@/hooks/useAppRouter";
import { useItemAmbientPalette } from "@/hooks/useItemAmbientPalette";
import { useLeaveWhenGone } from "@/hooks/useLeaveWhenGone";
import { playableQueueItems, useShuffleQueue } from "@/hooks/useShuffleQueue";
import { apiAtom } from "@/providers/JellyfinProvider";
import { OfflineModeProvider } from "@/providers/OfflineModeProvider";
import { getItemImageUrl } from "@/utils/jellyfin/image/getItemImageUrl";
import { storage } from "@/utils/mmkv";
import { getSeriesPlaybackTarget } from "@/utils/seriesPlaybackTarget";
import { formatDuration } from "@/utils/time";

// Height of the backdrop header, in layout points.
const HEADER_HEIGHT = 400;

const page: React.FC = () => {
  const navigation = useNavigation();
  const router = useRouter();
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
  const { startShuffle } = useShuffleQueue();

  // The series and its episodes, from the server or, offline, from the
  // downloads. Covered by components/series/useSeriesQueries.test.tsx.
  const { item, allEpisodes, isLoading } = useSeriesQueries(
    seriesId,
    isOffline,
  );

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

  const primaryPlayAction = useMemo(() => {
    if (!playbackTarget?.Id) return null;
    const resumeTicks = playbackTarget.UserData?.PlaybackPositionTicks ?? 0;
    const runtimeTicks = playbackTarget.RunTimeTicks ?? 0;
    const progress =
      resumeTicks > 0 && runtimeTicks > 0
        ? Math.min(1, Math.max(0.03, resumeTicks / runtimeTicks))
        : 0;
    const episodeTag =
      playbackTarget.ParentIndexNumber != null &&
      playbackTarget.IndexNumber != null
        ? `S${playbackTarget.ParentIndexNumber}:E${playbackTarget.IndexNumber}`
        : null;
    const label =
      resumeTicks > 0
        ? episodeTag
          ? `${t("home.continue_watching")} · ${episodeTag}`
          : t("home.continue_watching")
        : episodeTag
          ? `${t("player.play")} · ${episodeTag}`
          : t("player.play");
    const subLabel = resumeTicks > 0 ? formatDuration(resumeTicks) : null;

    return (
      <View>
        <Pressable
          testID='series-primary-play'
          accessibilityRole='button'
          accessibilityLabel={label}
          onPress={() =>
            router.push({
              pathname: "/items/page",
              params: {
                id: playbackTarget.Id!,
                ...(isOffline ? { offline: "true" } : {}),
              },
            })
          }
          style={({ pressed }) => [
            styles.playButton,
            pressed && styles.playButtonPressed,
          ]}
        >
          <Ionicons
            name='play-circle'
            size={22}
            color={HillsTheme.accentForeground}
          />
          <Text numberOfLines={1} style={styles.playButtonText}>
            {label}
          </Text>
          {subLabel ? (
            <Text numberOfLines={1} style={styles.playButtonSubText}>
              {subLabel}
            </Text>
          ) : null}
        </Pressable>
        {progress > 0 && (
          <View style={styles.playProgressTrack}>
            <View
              style={[styles.playProgressFill, { width: `${progress * 100}%` }]}
            />
          </View>
        )}
      </View>
    );
  }, [isOffline, playbackTarget, router, t]);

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

  if (!item) return null;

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
          style={{ paddingBottom: FLOATING_TAB_BAR_CLEARANCE }}
        >
          <SeriesHeader item={item} actionSlot={primaryPlayAction} />
          {!isOffline && (
            <View className='mb-4'>
              <NextUp seriesId={seriesId} />
            </View>
          )}
          {allEpisodes !== undefined && (
            <SeasonPicker item={item} initialSeasonIndex={initialSeasonIndex} />
          )}
          {!isOffline && <ItemPeopleSections item={item} className='mt-4' />}
          {!isOffline && <SimilarItems item={item} className='mt-4' />}
          <ItemDetailExtras item={item} />
        </View>
      </ParallaxScrollView>
    </OfflineModeProvider>
  );
};

const styles = StyleSheet.create({
  playButton: {
    height: 48,
    borderRadius: 999,
    backgroundColor: HillsTheme.accentSolid,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 18,
  },
  playButtonPressed: {
    opacity: 0.85,
  },
  playButtonText: {
    color: HillsTheme.accentForeground,
    fontSize: 15,
    fontWeight: "700",
    flexShrink: 1,
  },
  playButtonSubText: {
    color: "rgba(16, 17, 20, 0.72)",
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  playProgressTrack: {
    height: 3.5,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    overflow: "hidden",
    marginTop: 7,
    marginHorizontal: 6,
  },
  playProgressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: HillsTheme.accent,
  },
});

export default page;
