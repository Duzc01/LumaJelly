import { useAtomValue } from "jotai";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Platform, ScrollView, View } from "react-native";
import { useMMKVString } from "react-native-mmkv";
import { MoreCastRow } from "@/components/cast/MoreCastRow";
import { ListGroup } from "@/components/list/ListGroup";
import { ListItem } from "@/components/list/ListItem";
import { CustomLinksGroup } from "@/components/more/CustomLinksGroup";
import { FLOATING_TAB_BAR_CLEARANCE } from "@/constants/BottomNav";
import useRouter from "@/hooks/useAppRouter";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import { useSyncPlaySheet } from "@/hooks/useSyncPlaySheet";
import { useAndroidHeaderPadding } from "@/hooks/useTransparentHeaderPadding";
import { apiAtom, userAtom } from "@/providers/JellyfinProvider";
import { useOfflineMode } from "@/providers/OfflineModeProvider";
import { useSyncPlay } from "@/providers/SyncPlayProvider";
import { useSettings } from "@/utils/atoms/settings";
import {
  extractServerHostLabel,
  normalizeServerUrl,
  parseSavedServers,
} from "@/utils/multiServer";

/**
 * The More tab on a phone: what does not fit in the tab bar, as a grouped
 * list. Spec: components/more/MoreMenu.test.tsx.
 */
export const MoreMenu: React.FC = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const androidHeaderPadding = useAndroidHeaderPadding(10);
  const { settings } = useSettings();
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const offline = useOfflineMode();
  const syncPlay = useSyncPlay();
  const openSyncPlay = useSyncPlaySheet();
  const [previousServersJson] = useMMKVString("previousServers");

  const serverSummary = useMemo(() => {
    const saved = parseSavedServers(previousServersJson);
    const currentUrl = normalizeServerUrl(api?.basePath);
    const matched = saved.find(
      (server) => normalizeServerUrl(server.address) === currentUrl,
    );
    const name =
      matched?.name?.trim() || extractServerHostLabel(api?.basePath) || "";
    const count = Math.max(saved.length, currentUrl ? 1 : 0);
    if (!name) return count > 1 ? String(count) : undefined;
    return count > 1 ? `${name} · ${count}` : name;
  }, [api?.basePath, previousServersJson]);

  const showWatchlists =
    Boolean(settings?.streamyStatsServerUrl) && !settings?.hideWatchlistsTab;
  const isMac = Platform.OS === "ios" && Platform.isMacCatalyst;
  const showCast =
    !Platform.isTV && !isMac && !offline && Boolean(api) && Boolean(user);
  const showSyncPlay = syncPlay.available;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={{
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingBottom: Platform.isTV
          ? 0
          : insets.bottom + FLOATING_TAB_BAR_CLEARANCE,
      }}
    >
      <View
        className='p-4 flex flex-col gap-y-4'
        style={{ paddingTop: androidHeaderPadding }}
      >
        <ListGroup title={t("more.your_media")}>
          <ListItem
            icon='cloud-download-outline'
            title={t("home.downloads.downloads_title")}
            showArrow
            onPress={() => router.push("/(auth)/downloads")}
          />
          <ListItem
            icon='heart'
            title={t("tabs.favorites")}
            showArrow
            onPress={() => router.push("/(auth)/(tabs)/(more)/favorites")}
          />
          {showWatchlists && (
            <ListItem
              icon='list'
              title={t("watchlists.title")}
              showArrow
              onPress={() => router.push("/(auth)/(tabs)/(more)/watchlists")}
            />
          )}
        </ListGroup>

        {(showCast || showSyncPlay) && (
          <ListGroup>
            {showCast && <MoreCastRow />}
            {showSyncPlay && (
              <ListItem
                icon={syncPlay.group ? "people" : "people-outline"}
                title={t("syncplay.title")}
                value={syncPlay.group?.GroupName || undefined}
                showArrow
                onPress={() => openSyncPlay()}
              />
            )}
          </ListGroup>
        )}

        {settings?.showCustomMenuLinks && <CustomLinksGroup />}

        <ListGroup>
          <ListItem
            icon='server-outline'
            title={t("servers.title")}
            value={serverSummary}
            showArrow
            onPress={() => router.push("/(auth)/(tabs)/(more)/servers")}
          />
          {user?.Policy?.IsAdministrator && (
            <ListItem
              icon='play-circle'
              title={t("home.sessions.title")}
              showArrow
              onPress={() => router.push("/(auth)/(tabs)/(more)/sessions")}
            />
          )}
          <ListItem
            icon='settings'
            title={t("tabs.settings")}
            showArrow
            onPress={() => router.push("/(auth)/(tabs)/(more)/settings")}
          />
        </ListGroup>
      </View>
    </ScrollView>
  );
};
