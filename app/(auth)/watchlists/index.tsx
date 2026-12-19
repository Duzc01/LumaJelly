import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { useNavigation } from "expo-router";
import { useAtomValue } from "jotai";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  TouchableOpacity,
  TVFocusGuideView,
  useWindowDimensions,
  View,
} from "react-native";
import { Button } from "@/components/Button";
import { HeaderButton } from "@/components/common/HeaderButton";
import { HeaderIcon } from "@/components/common/HeaderIcon";
import { Text } from "@/components/common/Text";
import { Loader } from "@/components/Loader";
import { watchlistTypeLabel } from "@/components/watchlists/watchlistOptions";
import { DARK_REFRESH_CONTROL_PROPS, HillsTheme } from "@/constants/Colors";
import { getTVContentTop, getTVGridLayout } from "@/constants/TVSizes";
import { useScaledTVTypography } from "@/constants/TVTypography";
import useRouter from "@/hooks/useAppRouter";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";
import {
  useStreamystatsEnabled,
  useWatchlistsQuery,
} from "@/hooks/useWatchlists";
import { userAtom } from "@/providers/JellyfinProvider";
import { scaleSize } from "@/utils/scaleSize";
import type { StreamystatsWatchlist } from "@/utils/streamystats/types";

interface WatchlistCardProps {
  watchlist: StreamystatsWatchlist;
  isOwner: boolean;
  onPress: () => void;
}

const WatchlistCard: React.FC<WatchlistCardProps> = ({
  watchlist,
  isOwner,
  onPress,
}) => {
  const { t } = useTranslation();

  return (
    <TouchableOpacity
      onPress={onPress}
      className='bg-neutral-900 rounded-xl p-4 mx-4 mb-3'
      activeOpacity={0.7}
    >
      <View className='flex-row items-center justify-between mb-2'>
        <Text className='text-lg font-semibold flex-1' numberOfLines={1}>
          {watchlist.name}
        </Text>
        <View className='flex-row items-center gap-2'>
          {isOwner && (
            <View className='bg-purple-600/20 px-2 py-1 rounded'>
              <Text className='text-purple-400 text-xs'>
                {t("watchlists.you")}
              </Text>
            </View>
          )}
          <Ionicons
            name={watchlist.isPublic ? "globe-outline" : "lock-closed-outline"}
            size={16}
            color='#9ca3af'
          />
        </View>
      </View>

      {watchlist.description && (
        <Text className='text-neutral-400 text-sm mb-2' numberOfLines={2}>
          {watchlist.description}
        </Text>
      )}

      <View className='flex-row items-center gap-4'>
        <View className='flex-row items-center gap-1'>
          <Ionicons name='film-outline' size={14} color='#9ca3af' />
          <Text className='text-neutral-400 text-sm'>
            {t("watchlists.item_count", { count: watchlist.itemCount ?? 0 })}
          </Text>
        </View>
        {watchlist.allowedItemType && (
          <View className='bg-neutral-800 px-2 py-0.5 rounded'>
            <Text className='text-neutral-400 text-xs'>
              {watchlistTypeLabel(t, watchlist.allowedItemType)}
            </Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
};

const EmptyState: React.FC<{ onCreatePress: () => void }> = ({
  onCreatePress: _onCreatePress,
}) => {
  const { t } = useTranslation();

  return (
    <View className='flex-1 items-center justify-center px-8'>
      <Ionicons name='list-outline' size={64} color='#4b5563' />
      <Text className='text-xl font-semibold mt-4 text-center'>
        {t("watchlists.empty_title")}
      </Text>
      <Text className='text-neutral-400 text-center mt-2 mb-6'>
        {t("watchlists.empty_description")}
      </Text>
    </View>
  );
};

const NotConfiguredState: React.FC = () => {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <View className='flex-1 items-center justify-center px-8'>
      <Ionicons name='settings-outline' size={64} color='#4b5563' />
      <Text className='text-xl font-semibold mt-4 text-center'>
        {t("watchlists.not_configured_title")}
      </Text>
      <Text className='text-neutral-400 text-center mt-2 mb-6'>
        {t("watchlists.not_configured_description")}
      </Text>
      <Button
        onPress={() => router.push("/settings/plugins/streamystats/page")}
        className='px-6'
      >
        <Text className='font-semibold'>{t("watchlists.go_to_settings")}</Text>
      </Button>
    </View>
  );
};

const LoadFailedState: React.FC<{
  onRetry: () => void;
  retrying: boolean;
}> = ({ onRetry, retrying }) => {
  const { t } = useTranslation();
  const typography = useScaledTVTypography();
  // docs/conventions/tv.md: no purple accent on TV, and TV text follows the
  // TV type scale. The TV home's own Retry is drawn the same way.
  const isTV = Platform.isTV;

  return (
    <View className='flex-1 items-center justify-center px-8'>
      <Ionicons name='cloud-offline-outline' size={64} color='#4b5563' />
      <Text
        className='text-xl font-semibold mt-4 text-center'
        style={isTV ? { fontSize: typography.title } : undefined}
      >
        {t("watchlists.load_failed_title")}
      </Text>
      <Text
        className='text-neutral-400 text-center mt-2 mb-6'
        style={isTV ? { fontSize: typography.body } : undefined}
      >
        {t("watchlists.load_failed_description")}
      </Text>
      {/* Stays mounted while the lists are asked for again, so the focus
          a TV gave it stays on it. */}
      <Button
        onPress={onRetry}
        loading={retrying}
        color={isTV ? "black" : undefined}
        className='px-6'
      >
        {isTV && retrying ? (
          <Loader />
        ) : (
          <Text className='font-semibold'>{t("home.retry")}</Text>
        )}
      </Button>
    </View>
  );
};

const TVWatchlistCard: React.FC<{
  watchlist: StreamystatsWatchlist;
  isOwner: boolean;
  cardWidth: number;
  onPress: () => void;
}> = ({ watchlist, isOwner, cardWidth, onPress }) => {
  const { t } = useTranslation();
  const typography = useScaledTVTypography();
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        width: cardWidth,
        backgroundColor: focused ? HillsTheme.accentSolid : HillsTheme.surface,
        borderRadius: scaleSize(18),
        borderWidth: focused ? scaleSize(3) : 1,
        borderColor: focused ? HillsTheme.accentSolid : HillsTheme.border,
        padding: scaleSize(24),
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: scaleSize(12),
          marginBottom: scaleSize(10),
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            fontSize: typography.title,
            fontWeight: "700",
            color: focused
              ? HillsTheme.accentForeground
              : HillsTheme.textPrimary,
          }}
        >
          {watchlist.name}
        </Text>
        <Ionicons
          name={watchlist.isPublic ? "globe-outline" : "lock-closed-outline"}
          size={scaleSize(22)}
          color={
            focused ? HillsTheme.accentForeground : HillsTheme.textSecondary
          }
        />
      </View>
      {watchlist.description && (
        <Text
          numberOfLines={2}
          style={{
            fontSize: typography.callout,
            color: focused ? "#4B5563" : HillsTheme.textSecondary,
            marginBottom: scaleSize(14),
          }}
        >
          {watchlist.description}
        </Text>
      )}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: scaleSize(12),
        }}
      >
        <Text
          style={{
            fontSize: typography.callout,
            color: focused ? "#4B5563" : HillsTheme.textMuted,
          }}
        >
          {t("watchlists.item_count", { count: watchlist.itemCount ?? 0 })}
        </Text>
        <Text
          style={{
            fontSize: typography.callout,
            color: focused ? "#4B5563" : HillsTheme.textMuted,
          }}
        >
          {watchlistTypeLabel(t, watchlist.allowedItemType)}
        </Text>
        {isOwner && (
          <Text
            style={{
              fontSize: typography.callout,
              fontWeight: "600",
              color: focused
                ? HillsTheme.accentForeground
                : HillsTheme.textPrimary,
            }}
          >
            {t("watchlists.you")}
          </Text>
        )}
      </View>
    </Pressable>
  );
};

export default function WatchlistsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const typography = useScaledTVTypography();
  const androidHeaderPadding = useAndroidHeaderPadding(10);
  const user = useAtomValue(userAtom);
  const streamystatsEnabled = useStreamystatsEnabled();
  const {
    data: watchlists,
    isLoading,
    isFetching,
    errorUpdateCount,
    refetch,
  } = useWatchlistsQuery();
  // A query that failed with no list stays failed while it is asked for
  // again: query-core puts it back to pending meanwhile, and swapping the
  // page for the loader unmounted the Retry a TV had focused.
  const failed = !watchlists && errorUpdateCount > 0;
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const handleCreatePress = useCallback(() => {
    router.push("/watchlists/create");
  }, [router]);

  useLayoutEffect(() => {
    if (Platform.isTV) return;
    navigation.setOptions({
      headerRight: streamystatsEnabled
        ? () => (
            <HeaderButton onPress={handleCreatePress}>
              <HeaderIcon name='add' />
            </HeaderButton>
          )
        : undefined,
    });
  }, [handleCreatePress, navigation, streamystatsEnabled]);

  const handleWatchlistPress = useCallback(
    (watchlistId: number) => {
      router.push(`/watchlists/${watchlistId}`);
    },
    [router],
  );

  // Separate watchlists into "mine" and "public"
  const { myWatchlists, publicWatchlists } = useMemo(() => {
    if (!watchlists) return { myWatchlists: [], publicWatchlists: [] };

    const mine: StreamystatsWatchlist[] = [];
    const pub: StreamystatsWatchlist[] = [];

    for (const w of watchlists) {
      if (w.userId === user?.Id) {
        mine.push(w);
      } else {
        pub.push(w);
      }
    }

    return { myWatchlists: mine, publicWatchlists: pub };
  }, [watchlists, user?.Id]);

  // Combine into sections for FlashList
  const sections = useMemo(() => {
    const result: Array<
      | { type: "header"; title: string }
      | { type: "watchlist"; data: StreamystatsWatchlist; isOwner: boolean }
    > = [];

    if (myWatchlists.length > 0) {
      result.push({ type: "header", title: t("watchlists.my_watchlists") });
      for (const w of myWatchlists) {
        result.push({ type: "watchlist", data: w, isOwner: true });
      }
    }

    if (publicWatchlists.length > 0) {
      result.push({ type: "header", title: t("watchlists.public_watchlists") });
      for (const w of publicWatchlists) {
        result.push({ type: "watchlist", data: w, isOwner: false });
      }
    }

    return result;
  }, [myWatchlists, publicWatchlists, t]);

  if (!streamystatsEnabled) {
    return <NotConfiguredState />;
  }

  // A query that gave up has no list either: without this the page said the
  // server had none. Covered by components/watchlists/watchlistsPage.test.tsx.
  if (failed) {
    return (
      <LoadFailedState onRetry={() => void refetch()} retrying={isFetching} />
    );
  }

  // The list is empty until the Streamystats server answers, which left a
  // blank page. Covered by components/watchlists/watchlistsPage.test.tsx.
  if (isLoading && !watchlists) {
    return (
      <View
        testID='watchlists-loading'
        className='flex-1 items-center justify-center'
      >
        <Loader />
      </View>
    );
  }

  if (!isLoading && (!watchlists || watchlists.length === 0)) {
    return <EmptyState onCreatePress={handleCreatePress} />;
  }

  if (Platform.isTV) {
    const horizontalPadding = insets.left + scaleSize(80);
    const cardGap = scaleSize(24);
    const { columns, cardWidth } = getTVGridLayout(
      windowWidth - horizontalPadding * 2,
      scaleSize(420),
      cardGap,
      2,
      4,
    );
    type TVWatchlistRow =
      | { type: "header"; key: string; title: string }
      | {
          type: "cards";
          key: string;
          items: Array<{ data: StreamystatsWatchlist; isOwner: boolean }>;
        };
    const tvRows: TVWatchlistRow[] = [];
    const pushGroup = (
      title: string,
      list: StreamystatsWatchlist[],
      isOwner: boolean,
      prefix: string,
    ) => {
      if (list.length === 0) return;
      tvRows.push({ type: "header", key: `${prefix}-header`, title });
      for (let index = 0; index < list.length; index += columns) {
        const slice = list.slice(index, index + columns);
        tvRows.push({
          type: "cards",
          key: `${prefix}-row-${index}`,
          items: slice.map((item) => ({ data: item, isOwner })),
        });
      }
    };
    pushGroup(t("watchlists.my_watchlists"), myWatchlists, true, "mine");
    pushGroup(
      t("watchlists.public_watchlists"),
      publicWatchlists,
      false,
      "pub",
    );

    return (
      <View style={{ flex: 1, backgroundColor: HillsTheme.background }}>
        <FlatList
          data={tvRows}
          keyExtractor={(row) => row.key}
          removeClippedSubviews={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingTop: getTVContentTop(insets.top, scaleSize(96)),
            paddingBottom: insets.bottom + scaleSize(60),
            paddingHorizontal: horizontalPadding,
          }}
          renderItem={({ item: row }) => {
            if (row.type === "header") {
              return (
                <Text
                  style={{
                    fontSize: typography.heading,
                    fontWeight: "700",
                    color: HillsTheme.textPrimary,
                    marginTop: scaleSize(12),
                    marginBottom: scaleSize(18),
                  }}
                >
                  {row.title}
                </Text>
              );
            }
            return (
              <TVFocusGuideView
                style={{
                  flexDirection: "row",
                  gap: cardGap,
                  marginBottom: cardGap,
                  overflow: "visible",
                }}
              >
                {row.items.map((entry) => (
                  <TVWatchlistCard
                    key={entry.data.id}
                    watchlist={entry.data}
                    isOwner={entry.isOwner}
                    cardWidth={cardWidth}
                    onPress={() => handleWatchlistPress(entry.data.id)}
                  />
                ))}
              </TVFocusGuideView>
            );
          }}
        />
      </View>
    );
  }

  return (
    <FlashList
      data={sections}
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        paddingTop: androidHeaderPadding,
        paddingBottom: 100,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
      refreshControl={
        <RefreshControl
          {...DARK_REFRESH_CONTROL_PROPS}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          progressViewOffset={androidHeaderPadding}
        />
      }
      renderItem={({ item }) => {
        if (item.type === "header") {
          return (
            <Text className='text-lg font-bold px-4 pt-4 pb-2'>
              {item.title}
            </Text>
          );
        }

        return (
          <WatchlistCard
            watchlist={item.data}
            isOwner={item.isOwner}
            onPress={() => handleWatchlistPress(item.data.id)}
          />
        );
      }}
      getItemType={(item) => item.type}
    />
  );
}
