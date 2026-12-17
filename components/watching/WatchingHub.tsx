import { getLibraryApi, getShowApi } from "@jellyfin/sdk/lib/utils/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BlurTargetView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { useAtom } from "jotai";
import type { ComponentRef } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import type { CardData } from "@/components/cards/CardData";
import { Favorites } from "@/components/home/Favorites";
import { Upcoming } from "@/components/upcoming/Upcoming";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/constants/BottomNav";
import { HillsTheme } from "@/constants/Colors";
import { useInvalidatePlaybackProgressCache } from "@/hooks/useRevalidatePlaybackProgressCache";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { eventBus } from "@/utils/eventBus";
import { WatchingMediaList } from "./WatchingMediaList";
import {
  WATCHING_CAPSULE_HEIGHT,
  WATCHING_CAPSULE_TOP_GAP,
  WatchingSegmentCapsule,
  type WatchingSegmentKey,
  type WatchingSegmentOption,
} from "./WatchingSegmentCapsule";

const WATCHING_LIST_LIMIT = 40;
const CONTENT_GAP_BELOW_CAPSULE = 14;

export const WatchingHub: React.FC = () => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [api] = useAtom(apiAtom);
  const [user] = useAtom(userAtom);
  const queryClient = useQueryClient();
  const invalidateCache = useInvalidatePlaybackProgressCache();

  const [activeSegment, setActiveSegment] =
    useState<WatchingSegmentKey>("continue");
  const [refreshing, setRefreshing] = useState(false);

  const blurTargetRef = useRef<ComponentRef<typeof View>>(null);
  const continueListRef = useRef<FlatList<CardData>>(null);
  const nextUpListRef = useRef<FlatList<CardData>>(null);
  const favoritesScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const hasSession = Boolean(api && user?.Id);

  const segments = useMemo<WatchingSegmentOption[]>(
    () => [
      { key: "continue", label: t("home.continue_watching") },
      { key: "nextUp", label: t("home.next_up") },
      { key: "upcoming", label: t("upcoming.title") },
      { key: "favorites", label: t("tabs.favorites") },
    ],
    [t],
  );

  const continueQuery = useQuery({
    queryKey: ["watching", "continue", api?.basePath, user?.Id],
    queryFn: async () => {
      if (!api || !user?.Id) return [];
      const response = await getLibraryApi(api).getResumeItems({
        userId: user.Id,
        enableImageTypes: ["Primary", "Backdrop", "Thumb"],
        includeItemTypes: ["Movie", "Episode"],
        startIndex: 0,
        limit: WATCHING_LIST_LIMIT,
      });
      return response.data.Items ?? [];
    },
    enabled: hasSession,
    staleTime: 60 * 1000,
  });

  const nextUpQuery = useQuery({
    queryKey: ["watching", "nextUp", api?.basePath, user?.Id],
    queryFn: async () => {
      if (!api || !user?.Id) return [];
      const response = await getShowApi(api).getNextUp({
        userId: user.Id,
        fields: ["MediaSourceCount"],
        limit: WATCHING_LIST_LIMIT,
        startIndex: 0,
        enableImageTypes: ["Primary", "Backdrop", "Thumb"],
        enableResumable: false,
      });
      return response.data.Items ?? [];
    },
    enabled: hasSession && activeSegment === "nextUp",
    staleTime: 60 * 1000,
  });

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        invalidateCache(),
        queryClient.invalidateQueries({ queryKey: ["watching"] }),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [invalidateCache, queryClient]);

  useEffect(() => {
    const unsubscribe = eventBus.on("scrollToTop", () => {
      if (activeSegment === "continue") {
        continueListRef.current?.scrollToOffset({ offset: 0, animated: true });
      } else if (activeSegment === "nextUp") {
        nextUpListRef.current?.scrollToOffset({ offset: 0, animated: true });
      } else if (activeSegment === "favorites") {
        favoritesScrollRef.current?.scrollTo({ y: 0, animated: true });
      }
    });
    return () => {
      unsubscribe();
    };
  }, [activeSegment]);

  const contentPaddingTop =
    insets.top +
    WATCHING_CAPSULE_TOP_GAP +
    WATCHING_CAPSULE_HEIGHT +
    CONTENT_GAP_BELOW_CAPSULE;
  const contentPaddingBottom = insets.bottom + FLOATING_TAB_BAR_CLEARANCE;
  const horizontalInset = Math.max(insets.left, insets.right);

  return (
    <View style={styles.root}>
      <BlurTargetView ref={blurTargetRef} style={styles.contentHost}>
        {activeSegment === "continue" ? (
          <WatchingMediaList
            listRef={continueListRef}
            items={continueQuery.data ?? []}
            isLoading={continueQuery.isLoading}
            refreshing={refreshing}
            onRefresh={handleRefresh}
            emptyIcon='play-circle-outline'
            emptyTitle={t("watching.empty_continue_title")}
            emptySubtitle={t("watching.empty_continue_subtitle")}
            paddingTop={contentPaddingTop}
            paddingBottom={contentPaddingBottom}
            paddingLeft={insets.left}
            paddingRight={insets.right}
          />
        ) : activeSegment === "nextUp" ? (
          <WatchingMediaList
            listRef={nextUpListRef}
            items={nextUpQuery.data ?? []}
            isLoading={nextUpQuery.isLoading}
            refreshing={refreshing}
            onRefresh={handleRefresh}
            emptyIcon='albums-outline'
            emptyTitle={t("watching.empty_next_up_title")}
            emptySubtitle={t("watching.empty_next_up_subtitle")}
            paddingTop={contentPaddingTop}
            paddingBottom={contentPaddingBottom}
            paddingLeft={insets.left}
            paddingRight={insets.right}
          />
        ) : activeSegment === "upcoming" ? (
          <Upcoming
            contentPaddingTop={contentPaddingTop}
            contentPaddingBottom={contentPaddingBottom}
          />
        ) : (
          <ScrollView
            ref={favoritesScrollRef}
            nestedScrollEnabled
            contentInsetAdjustmentBehavior='never'
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                progressViewOffset={contentPaddingTop}
              />
            }
            contentContainerStyle={{
              paddingTop: contentPaddingTop,
              paddingBottom: contentPaddingBottom,
              paddingLeft: insets.left,
              paddingRight: insets.right,
            }}
          >
            <Favorites />
          </ScrollView>
        )}
      </BlurTargetView>

      <LinearGradient
        pointerEvents='none'
        colors={[
          HillsTheme.background,
          "rgba(16, 17, 20, 0.82)",
          "rgba(16, 17, 20, 0)",
        ]}
        locations={[0, 0.55, 1]}
        style={[styles.topScrim, { height: contentPaddingTop + 10 }]}
      />

      <WatchingSegmentCapsule
        segments={segments}
        activeKey={activeSegment}
        onSelect={setActiveSegment}
        topInset={insets.top}
        horizontalInset={horizontalInset}
        blurTarget={Platform.OS === "android" ? blurTargetRef : undefined}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: HillsTheme.background,
  },
  contentHost: {
    flex: 1,
  },
  topScrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
});
