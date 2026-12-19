import { Ionicons } from "@expo/vector-icons";
import { useAtomValue } from "jotai";
import type React from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Pressable,
  ScrollView,
  TVFocusGuideView,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "@/components/common/Text";
import { HillsTheme } from "@/constants/Colors";
import { getTVContentTop, getTVGridLayout } from "@/constants/TVSizes";
import { useScaledTVTypography } from "@/constants/TVTypography";
import useRouter from "@/hooks/useAppRouter";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useSyncPlaySheet } from "@/hooks/useSyncPlaySheet";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { useSyncPlay } from "@/providers/SyncPlayProvider";
import { useSettings } from "@/utils/atoms/settings";
import { extractServerHostLabel } from "@/utils/multiServer";
import { scaleSize } from "@/utils/scaleSize";
import { showsWatchlists } from "@/utils/tvTabs";

const HORIZONTAL_PADDING = scaleSize(60);
const GRID_GAP = scaleSize(24);

interface MoreCardEntry {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  testID: string;
  onPress: () => void;
}

interface MoreSection {
  key: string;
  title: string;
  items: MoreCardEntry[];
}

const TVMoreCard: React.FC<{
  entry: MoreCardEntry;
  width: number;
}> = ({ entry, width }) => {
  const typography = useScaledTVTypography();
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      testID={entry.testID}
      onPress={entry.onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        width,
        minHeight: scaleSize(132),
        borderRadius: scaleSize(20),
        paddingHorizontal: scaleSize(26),
        paddingVertical: scaleSize(22),
        backgroundColor: focused ? HillsTheme.accentSolid : HillsTheme.surface,
        borderWidth: focused ? scaleSize(3) : 1,
        borderColor: focused ? HillsTheme.accentSolid : HillsTheme.border,
        flexDirection: "row",
        alignItems: "center",
        gap: scaleSize(20),
      }}
    >
      <View
        style={{
          width: scaleSize(60),
          height: scaleSize(60),
          borderRadius: scaleSize(16),
          backgroundColor: focused
            ? "rgba(0, 0, 0, 0.1)"
            : HillsTheme.surfaceElevated,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons
          name={entry.icon}
          size={scaleSize(30)}
          color={focused ? HillsTheme.accentForeground : HillsTheme.textPrimary}
        />
      </View>
      <View style={{ flex: 1, gap: scaleSize(4) }}>
        <Text
          numberOfLines={1}
          style={{
            fontSize: typography.heading,
            fontWeight: "600",
            color: focused
              ? HillsTheme.accentForeground
              : HillsTheme.textPrimary,
          }}
        >
          {entry.title}
        </Text>
        {entry.subtitle ? (
          <Text
            numberOfLines={1}
            style={{
              fontSize: typography.callout,
              color: focused ? "#4B5563" : HillsTheme.textSecondary,
            }}
          >
            {entry.subtitle}
          </Text>
        ) : null}
      </View>
      <Ionicons
        name='chevron-forward'
        size={scaleSize(24)}
        color={focused ? HillsTheme.accentForeground : HillsTheme.textMuted}
      />
    </Pressable>
  );
};

export const TVMoreMenu: React.FC = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const typography = useScaledTVTypography();
  const { settings } = useSettings();
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const syncPlay = useSyncPlay();
  const openSyncPlay = useSyncPlaySheet();

  const showWatchlists = showsWatchlists(settings);
  const horizontalPadding = insets.left + HORIZONTAL_PADDING;
  const { cardWidth } = getTVGridLayout(
    windowWidth - 2 * horizontalPadding,
    scaleSize(420),
    GRID_GAP,
    2,
    3,
  );

  const serverLabel = api?.basePath
    ? extractServerHostLabel(api.basePath) || api.basePath
    : undefined;

  const sections = useMemo<MoreSection[]>(() => {
    const mediaItems: MoreCardEntry[] = [
      {
        key: "search",
        icon: "search",
        title: t("tabs.search"),
        testID: "tv-more-search",
        onPress: () => router.push("/(auth)/search"),
      },
      {
        key: "favorites",
        icon: "heart",
        title: t("tabs.favorites"),
        testID: "tv-more-favorites",
        onPress: () => router.push("/(auth)/favorites"),
      },
      ...(showWatchlists
        ? [
            {
              key: "watchlists",
              icon: "list" as const,
              title: t("watchlists.title"),
              testID: "tv-more-watchlists",
              onPress: () => router.push("/(auth)/watchlists"),
            },
          ]
        : []),
    ];

    const systemItems: MoreCardEntry[] = [
      {
        key: "servers",
        icon: "server-outline",
        title: t("servers.title"),
        subtitle: serverLabel,
        testID: "tv-more-servers",
        onPress: () => router.push("/(auth)/servers"),
      },
      ...(syncPlay.available
        ? [
            {
              key: "syncplay",
              icon: (syncPlay.group
                ? "people"
                : "people-outline") as keyof typeof Ionicons.glyphMap,
              title: t("syncplay.title"),
              subtitle: syncPlay.group?.GroupName || undefined,
              testID: "tv-more-syncplay",
              onPress: () => openSyncPlay(),
            },
          ]
        : []),
      ...(user?.Policy?.IsAdministrator
        ? [
            {
              key: "sessions",
              icon: "play-circle" as const,
              title: t("home.sessions.title"),
              testID: "tv-more-sessions",
              onPress: () => router.push("/(auth)/sessions"),
            },
          ]
        : []),
      {
        key: "settings",
        icon: "settings",
        title: t("tabs.settings"),
        testID: "tv-more-settings",
        onPress: () => router.push("/(auth)/settings"),
      },
    ];

    return [
      {
        key: "media",
        title: t("more.your_media"),
        items: mediaItems,
      },
      {
        key: "system",
        title: t("tabs.settings"),
        items: systemItems,
      },
    ];
  }, [
    openSyncPlay,
    router,
    serverLabel,
    showWatchlists,
    syncPlay.available,
    syncPlay.group,
    t,
    user?.Policy?.IsAdministrator,
  ]);

  return (
    <View style={{ flex: 1, backgroundColor: HillsTheme.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: getTVContentTop(insets.top, scaleSize(80)),
          paddingHorizontal: horizontalPadding,
          paddingBottom: insets.bottom + scaleSize(80),
          gap: scaleSize(36),
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: scaleSize(24),
          }}
        >
          <Text
            testID='tv-more-title'
            style={{
              fontSize: typography.title,
              fontWeight: "700",
              color: HillsTheme.textPrimary,
            }}
          >
            {t("tabs.more")}
          </Text>
          {user?.Name || serverLabel ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: scaleSize(12),
                paddingHorizontal: scaleSize(18),
                paddingVertical: scaleSize(10),
                borderRadius: scaleSize(999),
                backgroundColor: HillsTheme.surface,
                borderWidth: 1,
                borderColor: HillsTheme.border,
              }}
            >
              <Ionicons
                name='person-circle-outline'
                size={scaleSize(24)}
                color={HillsTheme.textSecondary}
              />
              <Text
                numberOfLines={1}
                style={{
                  fontSize: typography.callout,
                  color: HillsTheme.textSecondary,
                }}
              >
                {[user?.Name, serverLabel].filter(Boolean).join(" · ")}
              </Text>
            </View>
          ) : null}
        </View>

        {sections.map((section) => (
          <View key={section.key} style={{ gap: scaleSize(18) }}>
            <Text
              style={{
                fontSize: typography.heading,
                fontWeight: "600",
                color: HillsTheme.textSecondary,
              }}
            >
              {section.title}
            </Text>
            <TVFocusGuideView
              autoFocus
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: GRID_GAP,
              }}
            >
              {section.items.map((entry) => (
                <TVMoreCard key={entry.key} entry={entry} width={cardWidth} />
              ))}
            </TVFocusGuideView>
          </View>
        ))}
      </ScrollView>
    </View>
  );
};
