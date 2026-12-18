import type { BaseItemDto } from "@jellyfin/sdk/lib/generated-client/models";
import { useQuery } from "@tanstack/react-query";
import { useSegments } from "expo-router";
import { useAtomValue } from "jotai";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";
import { useMMKVString } from "react-native-mmkv";
import {
  getItemNavigation,
  itemRouter,
} from "@/components/common/TouchableItemRouter";
import useRouter from "@/hooks/useAppRouter";
import { usePrefetchSeriesEpisodes } from "@/hooks/usePrefetchSeriesEpisodes";
import { apiAtom, useJellyfin, userAtom } from "@/providers/JellyfinProvider";
import { temporarilyRevealedServerKeysAtom } from "@/utils/atoms/privateServers";
import {
  buildServerSessionKey,
  filterPublicServerEntries,
  filterPublicServers,
  flattenSavedServerEntries,
  formatServerAccountDisplayName,
  isAccountPrivate,
  isServerEntryHidden,
  normalizeServerUrl,
  parseSavedServers,
  resolveAccountBaseServerName,
  resolveConnectedServers,
  type ServerSession,
} from "@/utils/multiServer";

/**
 * Exposes all connected Jellyfin server sessions (active server + other saved
 * unlocked servers) and a helper to seamlessly open an item belonging to any
 * server (auto-switching the active session when needed).
 */
export function useMultiServerSessions() {
  const api = useAtomValue(apiAtom);
  const user = useAtomValue(userAtom);
  const { loginWithSavedCredential, saveCurrentAccount } = useJellyfin();
  const router = useRouter();
  const prefetchSeriesEpisodes = usePrefetchSeriesEpisodes();
  const segments = useSegments();
  const { t } = useTranslation();
  const [previousServersJson] = useMMKVString("previousServers");
  const temporarilyRevealedKeys = useAtomValue(
    temporarilyRevealedServerKeysAtom,
  );
  const [isSwitchingServer, setIsSwitchingServer] = useState(false);
  const revealedSignature = useMemo(
    () => [...temporarilyRevealedKeys].sort().join("|"),
    [temporarilyRevealedKeys],
  );

  const savedServers = useMemo(
    () => parseSavedServers(previousServersJson),
    [previousServersJson],
  );
  const publicSavedServers = useMemo(
    () => filterPublicServers(savedServers, temporarilyRevealedKeys),
    [savedServers, temporarilyRevealedKeys],
  );
  const savedEntries = useMemo(
    () => flattenSavedServerEntries(savedServers),
    [savedServers],
  );
  const publicSavedEntries = useMemo(
    () => filterPublicServerEntries(savedEntries, temporarilyRevealedKeys),
    [savedEntries, temporarilyRevealedKeys],
  );

  const currentSession = useMemo<ServerSession | null>(() => {
    if (!api?.basePath || !user?.Id) return null;
    const normalized = normalizeServerUrl(api.basePath);
    const currentKey = buildServerSessionKey(api.basePath, user.Id);
    const matched = savedServers.find(
      (server) => normalizeServerUrl(server.address) === normalized,
    );
    const matchedAccount = matched?.accounts?.find(
      (account) => account.userId === user.Id,
    );
    if (
      isServerEntryHidden(
        currentKey,
        isAccountPrivate(matched, matchedAccount),
        temporarilyRevealedKeys,
      )
    ) {
      return null;
    }
    const publicOnSameUrl = publicSavedEntries.filter(
      (entry) => normalizeServerUrl(entry.server.address) === normalized,
    );
    const baseName = resolveAccountBaseServerName(
      matched,
      matchedAccount,
      api.basePath,
    );
    return {
      key: currentKey,
      serverUrl: api.basePath,
      serverName: formatServerAccountDisplayName({
        baseName,
        username: user.Name || matchedAccount?.username || "",
        disambiguateWithUsername: publicOnSameUrl.length > 1,
      }),
      userId: user.Id,
      username: user.Name || matchedAccount?.username || "",
      api,
      isCurrent: true,
    };
  }, [
    api,
    publicSavedEntries,
    savedServers,
    temporarilyRevealedKeys,
    user?.Id,
    user?.Name,
  ]);

  const { data: resolvedServers } = useQuery({
    queryKey: [
      "multi-server-sessions",
      api?.basePath,
      user?.Id,
      previousServersJson ?? "",
      revealedSignature,
    ],
    queryFn: () =>
      resolveConnectedServers({
        currentApi: api,
        currentUser: user,
        savedServers,
        temporarilyRevealedKeys,
      }),
    enabled: Boolean(api?.basePath && user?.Id),
    staleTime: 30 * 1000,
  });

  const servers = useMemo<ServerSession[]>(() => {
    if (resolvedServers && resolvedServers.length > 0) return resolvedServers;
    return currentSession ? [currentSession] : [];
  }, [currentSession, resolvedServers]);

  const hasMultipleServers = servers.length > 1;
  const from = (segments as string[])[2] || "(home)";

  const ensureCurrentAccountSaved = useCallback(async () => {
    if (!api?.basePath || !user?.Id) return;
    const normalized = normalizeServerUrl(api.basePath);
    const alreadySaved = savedServers.some(
      (server) =>
        normalizeServerUrl(server.address) === normalized &&
        server.accounts?.some((account) => account.userId === user.Id),
    );
    if (alreadySaved) return;
    const matched = savedServers.find(
      (server) => normalizeServerUrl(server.address) === normalized,
    );
    try {
      await saveCurrentAccount({
        securityType: "none",
        serverName: resolveAccountBaseServerName(matched, null, api.basePath),
      });
    } catch {
      // Best effort; never block switching or adding another server.
    }
  }, [api?.basePath, saveCurrentAccount, savedServers, user?.Id]);

  const openServerItem = useCallback(
    async (item: BaseItemDto, server: ServerSession, fromOverride?: string) => {
      const targetFrom = fromOverride ?? from;
      const navigate = () => {
        if ("CollectionType" in item && item.CollectionType === "music") {
          router.push(itemRouter(item, targetFrom) as never);
          return;
        }
        router.push(getItemNavigation(item, targetFrom) as never);
      };

      if (server.isCurrent) {
        void prefetchSeriesEpisodes(item);
        navigate();
        return;
      }

      setIsSwitchingServer(true);
      try {
        await ensureCurrentAccountSaved();
        await loginWithSavedCredential(server.serverUrl, server.userId);
        navigate();
      } catch (error) {
        const message =
          error instanceof Error ? error.message : t("server.session_expired");
        Alert.alert(t("login.connection_failed"), message);
      } finally {
        setIsSwitchingServer(false);
      }
    },
    [
      ensureCurrentAccountSaved,
      from,
      loginWithSavedCredential,
      prefetchSeriesEpisodes,
      router,
      t,
    ],
  );

  return {
    servers,
    savedServers,
    publicSavedServers,
    savedEntries,
    publicSavedEntries,
    currentSession,
    hasMultipleServers,
    isSwitchingServer,
    ensureCurrentAccountSaved,
    openServerItem,
  };
}
